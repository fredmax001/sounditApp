"""
Sound It - User Behaviour Tracking Service
Records meaningful user interactions with weighted importance points,
debouncing duplicate actions and piping events to the User Interest Engine.
"""
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session
from sqlalchemy import desc

from models import (
    UserActivity,
    UserActivityEvent,
    User,
    Event,
    ArtistProfile,
    BusinessProfile,
    OrganizerProfile,
    Venue,
    City,
)
import logging

logger = logging.getLogger("soundit.activity_tracker")

# Initial configurable activity weights (includes canonical click-tracking events)
DEFAULT_WEIGHTS: Dict[str, float] = {
    "view_event": 2.0,
    "save_event": 5.0,
    "ticket_click": 5.0,
    "view_artist": 2.0,
    "follow_artist": 5.0,
    "follow_venue": 5.0,
    "view_venue": 2.0,
    "notification_click": 3.0,
    "city_filter_change": 1.5,
    "profile_view": 1.0,
    "artist_view": 2.0,
    "category_search": 2.0,
    "reel_watch": 2.0,
    "reel_like": 3.0,
    "reel_share": 4.0,
    "reel_save": 3.0,
    "community_post_view": 1.0,
    "community_post_like": 3.0,
    "community_post_comment": 4.0,
    "event_collection_view": 1.5,
    "event_view": 2.0,
    "event_save": 5.0,
    "follow": 5.0,
    "unfollow": 0.5,
    "ticket_purchase": 10.0,
    "event_attendance": 12.0,
    "venue_explore": 2.0,
    "friend_invite": 3.0,
    "social_interaction": 2.0,
}

# Category mappings for interest attribution
CATEGORY_KEYWORDS = {
    "afrobeats": ["afrobeats", "amapiano", "afro", "afropop", "boa", "burna", "wizkid"],
    "hip_hop": ["hip-hop", "hiphop", "rap", "trap", "r&b", "rnb", "urban"],
    "djs": ["dj", "deck", "turntable", "mixing", "electronic", "edm", "house", "techno"],
    "live_music": ["live", "band", "concert", "performance", "acoustic", "singer", "artist"],
    "nightlife": ["nightlife", "club", "party", "lounge", "bar", "late night", "after hours"],
    "restaurants": ["restaurant", "food", "dining", "cuisine", "drink", "cocktail", "brunch"],
    "venues": ["venue", "rooftop", "hall", "stadium", "space"],
    "community": ["community", "meetup", "networking", "workshop", "social", "dance"],
}

def detect_categories(text: Optional[str]) -> list[str]:
    """Extract relevant interest categories from title, description, or search query."""
    if not text:
        return []
    text_lower = text.lower()
    matched = []
    for cat, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in text_lower for kw in keywords):
            matched.append(cat)
    return matched

def _normalize_city_value(city_raw: Any) -> Optional[str]:
    if not city_raw:
        return None
    if hasattr(city_raw, "value"):
        val = str(city_raw.value).strip().lower()
    else:
        val = str(city_raw).strip().lower()
    if not val or val in ("all", "none", "null"):
        return None
    return val.replace(" ", "_")


def _normalize_genres(raw_genres: Optional[List[str]] = None, category: Optional[str] = None, text: Optional[str] = None) -> List[str]:
    found: List[str] = []
    seen = set()
    candidates: List[str] = []
    if raw_genres:
        for g in raw_genres:
            if g:
                candidates.append(str(g).strip())
    if category:
        candidates.append(str(category).strip())
    if text:
        for g_kw in ("Afrobeats", "Amapiano", "R&B", "House", "Hip Hop", "Techno", "Electronic", "Latin", "Dancehall", "Jazz", "Live Music"):
            if g_kw.lower() in text.lower():
                candidates.append(g_kw)
    for item in candidates:
        for part in item.replace("/", ",").split(","):
            clean = part.strip()
            if not clean:
                continue
            key = clean.lower()
            if key not in seen:
                seen.add(key)
                found.append(clean)
    return found[:8]


def _normalize_canonical_action_and_entity(action_type: str, entity_type: Optional[str]) -> tuple[str, str]:
    act = (action_type or "").strip().lower()
    ent = (entity_type or "").strip().lower()

    if ent in ("dj", "artists"):
        ent = "artist"
    elif ent in ("business", "organizer", "club", "lounge", "venues"):
        ent = "venue"
    elif ent == "events":
        ent = "event"

    pair_map = {
        ("view", "event"): ("view_event", "event"),
        ("event_view", "event"): ("view_event", "event"),
        ("save", "event"): ("save_event", "event"),
        ("event_save", "event"): ("save_event", "event"),
        ("purchase", "event"): ("ticket_click", "event"),
        ("view", "artist"): ("view_artist", "artist"),
        ("artist_view", "artist"): ("view_artist", "artist"),
        ("profile_view", "artist"): ("view_artist", "artist"),
        ("follow", "artist"): ("follow_artist", "artist"),
        ("view", "venue"): ("view_venue", "venue"),
        ("profile_view", "venue"): ("view_venue", "venue"),
        ("venue_explore", "venue"): ("view_venue", "venue"),
        ("follow", "venue"): ("follow_venue", "venue"),
    }
    if (act, ent) in pair_map:
        return pair_map[(act, ent)]
    if act == "city_filter_change" or ent == "city":
        return ("city_filter_change", "city")
    if act == "notification_click":
        return ("notification_click", ent or "event")
    return (act or "view_event", ent or "event")


def _resolve_entity_city_and_genres(
    db: Session,
    entity_type: str,
    entity_id: Optional[int],
    explicit_city: Optional[str],
    explicit_genres: List[str],
) -> tuple[Optional[str], List[str]]:
    city = _normalize_city_value(explicit_city)
    genres = list(explicit_genres)
    if not entity_id:
        return city, genres
    try:
        if entity_type == "event":
            ev = db.query(Event).filter(Event.id == entity_id).first()
            if ev:
                if not city:
                    city = _normalize_city_value(ev.city)
                raw_tags = ev.tags if isinstance(ev.tags, list) else []
                genres = _normalize_genres(genres + raw_tags, category=ev.event_type, text=f"{ev.title or ''} {ev.description or ''}")
        elif entity_type == "artist":
            ap = db.query(ArtistProfile).filter((ArtistProfile.id == entity_id) | (ArtistProfile.user_id == entity_id)).first()
            if ap:
                if not city:
                    city = _normalize_city_value(ap.city)
                raw_tags = ap.genre_tags if isinstance(ap.genre_tags, list) else []
                genres = _normalize_genres(genres + raw_tags, category=ap.genre, text=ap.bio or "")
        elif entity_type == "venue":
            bp = db.query(BusinessProfile).filter((BusinessProfile.id == entity_id) | (BusinessProfile.user_id == entity_id)).first()
            op = None if bp else db.query(OrganizerProfile).filter((OrganizerProfile.id == entity_id) | (OrganizerProfile.user_id == entity_id)).first()
            vn = None if (bp or op) else db.query(Venue).filter(Venue.id == entity_id).first()
            if bp:
                if not city:
                    city = _normalize_city_value(bp.city)
                b_types = bp.business_type if isinstance(bp.business_type, list) else []
                genres = _normalize_genres(genres + b_types, text=bp.description or "")
            elif op:
                if not city:
                    city = _normalize_city_value(op.city)
                genres = _normalize_genres(genres, text=op.description or "")
            elif vn:
                if not city:
                    city = _normalize_city_value(vn.city)
                genres = _normalize_genres(genres, category=vn.category, text=vn.description or "")
    except Exception:
        pass
    return city, genres


def track_activity(
    db: Session,
    user_id: int,
    action_type: str,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    category: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    weight: Optional[float] = None,
    dedup_window_minutes: int = 5,
    city: Optional[str] = None,
    genres: Optional[List[str]] = None,
) -> Optional[UserActivityEvent]:
    """
    Log a meaningful user interaction into user_activity_events (plus legacy user_activities)
    with debouncing, preferred_city updates, and 30-day interest scoring.
    """
    if not user_id:
        return None

    meta = dict(metadata or {})
    if category:
        meta["category"] = category

    canonical_action, canonical_entity = _normalize_canonical_action_and_entity(action_type, entity_type)
    raw_city = city or meta.get("city")
    raw_genres = genres if genres is not None else (meta.get("genres") if isinstance(meta.get("genres"), list) else None)
    normalized_genres = _normalize_genres(raw_genres, category=category)
    resolved_city, resolved_genres = _resolve_entity_city_and_genres(
        db, canonical_entity, entity_id, raw_city, normalized_genres
    )

    now = datetime.now(timezone.utc)
    final_weight = float(
        weight if weight is not None else DEFAULT_WEIGHTS.get(canonical_action, DEFAULT_WEIGHTS.get(action_type, 1.0))
    )

    # Debounce passive views within dedup_window_minutes; never debounce explicit high-intent actions
    passive_actions = {"view_event", "view_artist", "view_venue", "profile_view", "artist_view", "event_view", "reel_watch", "community_post_view"}
    if canonical_action in passive_actions and dedup_window_minutes > 0:
        cutoff = now - timedelta(minutes=dedup_window_minutes)
        recent = (
            db.query(UserActivityEvent.id)
            .filter(
                UserActivityEvent.user_id == user_id,
                UserActivityEvent.action_type == canonical_action,
                UserActivityEvent.entity_type == canonical_entity,
                UserActivityEvent.entity_id == entity_id,
                UserActivityEvent.created_at >= cutoff,
            )
            .first()
        )
        if recent:
            return None

    # Update active preferred_city when user changes city filter
    if canonical_action == "city_filter_change" and resolved_city:
        user = db.query(User).filter(User.id == user_id).first()
        if user:
            for enum_city in City:
                if enum_city.value.lower() == resolved_city:
                    user.preferred_city = enum_city
                    break

    event_row = UserActivityEvent(
        user_id=user_id,
        action_type=canonical_action,
        entity_type=canonical_entity,
        entity_id=entity_id,
        city=resolved_city,
        genres=resolved_genres,
        weight=final_weight,
        metadata_json=meta,
        created_at=now,
    )
    db.add(event_row)

    # Maintain backwards-compatible UserActivity log
    activity = UserActivity(
        user_id=user_id,
        action_type=canonical_action,
        entity_type=canonical_entity,
        entity_id=entity_id,
        weight=final_weight,
        metadata_json={**meta, "city": resolved_city, "genres": resolved_genres},
        created_at=now,
    )
    db.add(activity)

    try:
        db.commit()
        db.refresh(event_row)

        # Pipe activity directly to interest engine
        _pipe_to_interest_engine(
            db,
            user_id,
            canonical_action,
            canonical_entity,
            entity_id,
            {**meta, "tags": resolved_genres},
            final_weight,
        )
        return event_row
    except Exception as e:
        db.rollback()
        logger.error(f"Failed to record activity for user {user_id}: {e}")
        return None

def _pipe_to_interest_engine(
    db: Session,
    user_id: int,
    action_type: str,
    entity_type: Optional[str],
    entity_id: Optional[int],
    metadata: Optional[Dict[str, Any]],
    weight: float,
):
    """Internal helper to infer category and update user interest score."""
    from services.interest_engine import update_user_interest

    categories = []
    meta = metadata or {}

    # Explicit category in metadata
    if "category" in meta and meta["category"]:
        cat = str(meta["category"]).lower()
        if cat in CATEGORY_KEYWORDS:
            categories.append(cat)

    # Category from query or text
    if "query" in meta:
        categories.extend(detect_categories(meta["query"]))
    if "title" in meta:
        categories.extend(detect_categories(meta["title"]))
    if "tags" in meta and isinstance(meta["tags"], list):
        for tag in meta["tags"]:
            categories.extend(detect_categories(str(tag)))

    # Inferred categories from action / entity type
    if action_type in ("reel_watch", "reel_like", "reel_share"):
        categories.append("djs")
        categories.append("nightlife")
    elif action_type in ("ticket_purchase", "ticket_click", "event_save", "save_event", "event_view", "view_event", "event_attendance"):
        categories.append("events")
        categories.append("nightlife")
    elif action_type in ("artist_view", "view_artist", "follow_artist", "follow"):
        categories.append("artists")
        categories.append("live_music")
    elif action_type in ("view_venue", "follow_venue", "venue_explore"):
        categories.append("venues")
        categories.append("nightlife")
    elif action_type in ("community_post_view", "community_post_like", "community_post_comment"):
        categories.append("community")

    # Update each unique category score
    for cat in set(categories):
        try:
            update_user_interest(db, user_id, cat, weight)
        except Exception as e:
            logger.warning(f"Could not update interest {cat} for user {user_id}: {e}")

# Alias for compatibility
track_user_activity = track_activity

