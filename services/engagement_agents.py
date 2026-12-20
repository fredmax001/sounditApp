"""
Sound It - Automated User Engagement Notification Engines
Replaces legacy 4-worker spam (including Provider Activation Coach) with
2 focused, click-learning, user-facing engines:

1. morning_reminder — Daily 09:00 local time (Push + In-App)
   Picks 1 high-value reminder via 4-step fallback waterfall:
     1) Upcoming Event in User's City (7d / 3d / Tomorrow / newly published)
     2) Artist / DJ Spotlight in User's City matching genres/follows
     3) Active Venue Spotlight in User's City matching browsing history
     4) National Fallback (highest-engagement upcoming event or featured artist)
   Enforces: 30-day entity dedup, max 3 pushes/week/user, and 14-day pause after 4 consecutive ignores.

2. weekly_digest — Thursday 09:00 local time (Email + Push, Email On by default)
   Compiles up to 5 curated recommendations from user's city (or national highlights):
     - 2 Upcoming Events
     - 2 DJs / Artists
     - 1 Featured Venue
   Delivers responsive dark-mode HTML email (#060D06 / #0D160D / #D4E600) with one-click preferences & unsubscribe.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from models import (
    AgentConfiguration,
    AgentMessageDraft,
    ArtistFollow,
    ArtistProfile,
    BusinessProfile,
    Event,
    EventStatus,
    Notification,
    NotificationPreference,
    OrganizerProfile,
    ScheduledNotification,
    User,
    UserActivityEvent,
    UserEngagementProfile,
    Venue,
)
from services.activity_tracker import track_activity
from services.anti_spam import has_purchased_ticket
from services.interest_engine import compute_user_weekly_affinity
from services.timezone_service import (
    DEFAULT_TIMEZONE,
    local_to_utc,
    utc_to_local,
    validate_iana_timezone,
)

logger = logging.getLogger("soundit.engagement_agents")

# ---------------------------------------------------------------------------
# Engine Definitions (Strictly 2 Focused User-Facing Engines)
# ---------------------------------------------------------------------------

DEFAULT_AGENT_SPECS: List[Dict[str, Any]] = [
    {
        "agent_key": "morning_reminder",
        "name": "Morning Smart Reminder",
        "description": (
            "Delivers 1 personalized morning pick at 09:00 user local time via a 4-step waterfall "
            "(Upcoming City Event -> Artist/DJ Spotlight -> Venue Spotlight -> National Highlight). "
            "Enforces 30-day per-entity dedup, max 3/week cap, and 14-day pause after 4 consecutive ignores."
        ),
        "is_enabled": True,
        "mode": "preview",
        "default_send_hour": 9,
        "max_per_week": 3,
        "cooldown_days": 30,
        "channels": ["push", "in_app"],
        "config": {
            "ignore_pause_threshold": 4,
            "pause_days": 14,
            "entity_dedup_days": 30,
        },
    },
    {
        "agent_key": "weekly_digest",
        "name": "Weekly Personalized City Digest",
        "description": (
            "Compiles up to 5 click-personalized recommendations every Thursday at 09:00 user local time "
            "(2 Upcoming Events + 2 DJs/Artists + 1 Featured Venue) delivered via Email + Push "
            "with a dark-mode HTML digest template and one-click unsubscribe."
        ),
        "is_enabled": True,
        "mode": "preview",
        "default_send_hour": 9,
        "max_per_week": 1,
        "cooldown_days": 7,
        "channels": ["email", "push"],
        "config": {
            "send_weekday": 3,  # Thursday (Mon=0 .. Sun=6)
            "max_events": 2,
            "max_artists": 2,
            "max_venues": 1,
        },
    },
]

ACTIVE_ENGINE_KEYS = ("morning_reminder", "weekly_digest")


def purge_legacy_engine_data(db: Session) -> Dict[str, int]:
    """Deletes all non-active/legacy engine drafts, linked scheduled notifications, and configs."""
    legacy_sched_ids = [
        r[0]
        for r in db.query(AgentMessageDraft.scheduled_notification_id)
        .filter(
            ~AgentMessageDraft.agent_key.in_(ACTIVE_ENGINE_KEYS),
            AgentMessageDraft.scheduled_notification_id.isnot(None),
        )
        .all()
        if r[0] is not None
    ]
    sched_deleted = 0
    if legacy_sched_ids:
        sched_deleted = (
            db.query(ScheduledNotification)
            .filter(ScheduledNotification.id.in_(legacy_sched_ids))
            .delete(synchronize_session=False)
        )
    drafts_deleted = (
        db.query(AgentMessageDraft)
        .filter(~AgentMessageDraft.agent_key.in_(ACTIVE_ENGINE_KEYS))
        .delete(synchronize_session=False)
    )
    configs_deleted = (
        db.query(AgentConfiguration)
        .filter(~AgentConfiguration.agent_key.in_(ACTIVE_ENGINE_KEYS))
        .delete(synchronize_session=False)
    )
    if sched_deleted or drafts_deleted or configs_deleted:
        db.commit()
    return {
        "scheduled_deleted": int(sched_deleted or 0),
        "drafts_deleted": int(drafts_deleted or 0),
        "configs_deleted": int(configs_deleted or 0),
    }


def ensure_default_agent_configs(db: Session) -> Dict[str, AgentConfiguration]:
    """Purges legacy engine configs/drafts and idempotently ensures the 2 active engines exist."""
    purge_legacy_engine_data(db)

    existing = {
        c.agent_key: c
        for c in db.query(AgentConfiguration)
        .filter(AgentConfiguration.agent_key.in_(["morning_reminder", "weekly_digest"]))
        .all()
    }
    created_any = False
    for spec in DEFAULT_AGENT_SPECS:
        if spec["agent_key"] not in existing:
            cfg = AgentConfiguration(
                agent_key=spec["agent_key"],
                name=spec["name"],
                description=spec["description"],
                is_enabled=spec["is_enabled"],
                mode=spec["mode"],
                default_send_hour=spec["default_send_hour"],
                max_per_week=spec["max_per_week"],
                cooldown_days=spec["cooldown_days"],
                channels=list(spec["channels"]),
                config=dict(spec["config"]),
            )
            db.add(cfg)
            existing[spec["agent_key"]] = cfg
            created_any = True
    if created_any:
        db.commit()
        for cfg in existing.values():
            db.refresh(cfg)
    return existing


# ---------------------------------------------------------------------------
# Helpers: Normalization, Local Morning / Thursday Scheduling, Eligibility
# ---------------------------------------------------------------------------

def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _city_str(val: Any) -> str:
    if val is None:
        return ""
    if hasattr(val, "value"):
        return str(val.value).strip().lower()
    return str(val).strip().lower()


def _city_display(city_key: str) -> str:
    if not city_key or city_key == "all":
        return "China"
    return city_key.replace("_", " ").title()


def _role_str(user: User) -> str:
    r = getattr(user, "role", None) or "user"
    if hasattr(r, "value"):
        r = r.value
    return str(r).strip().lower()


def _is_user_active(user: User) -> bool:
    if not user or not user.email:
        return False
    email_l = user.email.lower()
    if "@deleted." in email_l or "deleted_" in email_l:
        return False
    status_val = getattr(user, "status", None)
    if status_val is not None:
        s = status_val.value if hasattr(status_val, "value") else str(status_val)
        if s.lower() not in ("active", "approved", "verified"):
            return False
    return True


def _get_or_create_engagement_profile(db: Session, user_id: int) -> UserEngagementProfile:
    prof = db.query(UserEngagementProfile).filter(UserEngagementProfile.user_id == user_id).first()
    if not prof:
        prof = UserEngagementProfile(
            user_id=user_id,
            preferred_topics={},
            suppressed_topics=[],
            total_sent=0,
            total_opened=0,
            total_clicked=0,
            consecutive_ignored=0,
        )
        db.add(prof)
        db.flush()
    return prof


def _compute_target_morning_utc(
    user: User,
    default_hour: int = 9,
) -> Tuple[datetime, int]:
    """Schedules for 09:00 (or configured hour) in user's local timezone."""
    now_utc = datetime.now(timezone.utc)
    tz_str = validate_iana_timezone(getattr(user, "timezone", None) or DEFAULT_TIMEZONE)
    target_hour = max(6, min(22, int(default_hour or 9)))
    local_now = utc_to_local(now_utc, tz_str)

    if local_now.hour == target_hour or (target_hour <= local_now.hour <= min(22, target_hour + 1)):
        return now_utc, target_hour

    target_date = local_now.date()
    if local_now.hour > target_hour + 1:
        target_date = target_date + timedelta(days=1)

    target_local = datetime(
        year=target_date.year,
        month=target_date.month,
        day=target_date.day,
        hour=target_hour,
        minute=0,
        second=0,
    )
    return local_to_utc(target_local, tz_str), target_hour


def _compute_thursday_send_utc(
    user: User,
    default_hour: int = 9,
    target_weekday: int = 3,  # Thursday = 3
) -> Tuple[datetime, int]:
    """Schedules for Thursday 09:00 in user's local timezone."""
    now_utc = datetime.now(timezone.utc)
    tz_str = validate_iana_timezone(getattr(user, "timezone", None) or DEFAULT_TIMEZONE)
    target_hour = max(6, min(22, int(default_hour or 9)))
    local_now = utc_to_local(now_utc, tz_str)

    days_ahead = (target_weekday - local_now.weekday()) % 7
    if days_ahead == 0 and target_hour <= local_now.hour <= min(22, target_hour + 2):
        return now_utc, target_hour
    if days_ahead == 0 and local_now.hour > target_hour + 2:
        days_ahead = 7

    target_date = local_now.date() + timedelta(days=days_ahead)
    target_local = datetime(
        year=target_date.year,
        month=target_date.month,
        day=target_date.day,
        hour=target_hour,
        minute=0,
        second=0,
    )
    return local_to_utc(target_local, tz_str), target_hour


def _sync_user_ignore_fatigue(
    db: Session,
    user_id: int,
    eng_profile: UserEngagementProfile,
    ignore_threshold: int = 4,
    pause_days: int = 14,
) -> int:
    """
    Counts consecutive sent automated pushes without open/click.
    Pauses automated pushes for 14 days when >= 4 consecutive pushes go ignored.
    """
    now = datetime.now(timezone.utc)
    stale_cutoff = now - timedelta(hours=24)

    recent_sent = (
        db.query(AgentMessageDraft)
        .filter(
            AgentMessageDraft.user_id == user_id,
            AgentMessageDraft.agent_key.in_(["morning_reminder", "event_radar", "talent_spotlight"]),
            AgentMessageDraft.status.in_(["sent", "opened", "clicked"]),
            AgentMessageDraft.sent_at.isnot(None),
        )
        .order_by(desc(AgentMessageDraft.sent_at))
        .limit(10)
        .all()
    )

    consec = 0
    for d in recent_sent:
        if d.clicked_at or d.opened_at:
            break
        sent_dt = _as_utc(d.sent_at)
        if sent_dt and sent_dt <= stale_cutoff:
            consec += 1
        elif sent_dt:
            # Very recently sent (<24h); wait before marking ignored unless older ones already reached threshold
            continue

    eng_profile.consecutive_ignored = consec
    if consec >= ignore_threshold:
        if not eng_profile.throttled_until or _as_utc(eng_profile.throttled_until) < now:
            eng_profile.throttled_until = now + timedelta(days=pause_days)
    return consec


def _was_entity_sent_recently(
    db: Session,
    user_id: int,
    entity_type: str,
    entity_id: int,
    days: int = 30,
) -> bool:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    row = (
        db.query(AgentMessageDraft.id)
        .filter(
            AgentMessageDraft.user_id == user_id,
            AgentMessageDraft.entity_type == entity_type,
            AgentMessageDraft.entity_id == entity_id,
            AgentMessageDraft.status.in_(["draft", "queued", "sent", "opened", "clicked"]),
            AgentMessageDraft.created_at >= cutoff,
        )
        .first()
    )
    return row is not None


def _morning_weekly_count(db: Session, user_id: int, days: int = 7) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    return int(
        db.query(func.count(AgentMessageDraft.id))
        .filter(
            AgentMessageDraft.user_id == user_id,
            AgentMessageDraft.agent_key == "morning_reminder",
            AgentMessageDraft.status.in_(["draft", "queued", "sent", "opened", "clicked"]),
            AgentMessageDraft.created_at >= cutoff,
        )
        .scalar()
        or 0
    )


def _extract_genres(raw_list: Any, *strings: Optional[str]) -> List[str]:
    out: List[str] = []
    if isinstance(raw_list, list):
        for x in raw_list:
            if x:
                out.append(str(x).strip().lower())
    for s in strings:
        if s:
            for part in str(s).replace("/", ",").split(","):
                clean = part.strip().lower()
                if clean:
                    out.append(clean)
    return out


def _genre_match_score(user_genres: List[str], item_genres: List[str]) -> int:
    if not user_genres or not item_genres:
        return 0
    u_set = {g.strip().lower() for g in user_genres if g}
    score = 0
    for ig in item_genres:
        for ug in u_set:
            if ug in ig or ig in ug:
                score += 1
    return score


def _persist_and_maybe_queue_draft(
    db: Session,
    agent_cfg: AgentConfiguration,
    user: User,
    *,
    angle_key: str,
    entity_type: str,
    entity_id: Optional[int],
    idempotency_key: str,
    title: str,
    message: str,
    action_url: str,
    reasoning: str,
    scheduled_for_utc: datetime,
    local_send_hour: int,
    category: str,
    city: Optional[str] = None,
    channels: Optional[List[str]] = None,
    payload_json: Optional[Dict[str, Any]] = None,
) -> Optional[AgentMessageDraft]:
    existing = (
        db.query(AgentMessageDraft.id)
        .filter(AgentMessageDraft.idempotency_key == idempotency_key)
        .first()
    )
    if existing:
        return None

    eff_channels = channels or list(agent_cfg.channels or ["push", "in_app"])
    draft = AgentMessageDraft(
        agent_key=agent_cfg.agent_key,
        user_id=user.id,
        recipient_role=_role_str(user),
        city=city or _city_str(user.preferred_city) or "shanghai",
        language=getattr(user, "preferred_language", None) or "en",
        angle_key=angle_key,
        entity_type=entity_type,
        entity_id=entity_id,
        idempotency_key=idempotency_key,
        title=title[:200],
        message=message,
        action_url=action_url,
        reasoning=reasoning,
        channels=eff_channels,
        generated_by="smart_engine",
        payload_json=payload_json,
        scheduled_for_utc=scheduled_for_utc,
        local_send_hour=local_send_hour,
        status="draft",
    )
    db.add(draft)
    db.flush()

    if agent_cfg.mode == "autopilot":
        _enqueue_draft_to_scheduled_notification(db, draft, category=category)

    db.commit()
    db.refresh(draft)
    return draft


def _enqueue_draft_to_scheduled_notification(
    db: Session,
    draft: AgentMessageDraft,
    category: str = "recommendations",
    immediate: bool = False,
) -> ScheduledNotification:
    live_cfg = db.query(AgentConfiguration).filter(AgentConfiguration.agent_key == draft.agent_key).first()
    eff_channels = list(live_cfg.channels) if (live_cfg and live_cfg.channels is not None) else list(draft.channels or ["push", "in_app"])
    draft.channels = eff_channels
    ch_set = set(eff_channels)

    if "email" in ch_set and ("push" in ch_set or "in_app" in ch_set):
        channel_str = "all"
    elif "email" in ch_set:
        channel_str = "email"
    elif "push" in ch_set:
        channel_str = "push"
    else:
        channel_str = "in_app"

    track_url = f"https://sounditent.com/api/v1/agents/track-click/{draft.id}"
    sched_time = datetime.now(timezone.utc) if immediate else (draft.scheduled_for_utc or datetime.now(timezone.utc))

    sched_data: Dict[str, Any] = {
        "agent_key": draft.agent_key,
        "agent_draft_id": draft.id,
        "entity_type": draft.entity_type,
        "entity_id": draft.entity_id,
        "event_id": draft.entity_id if draft.entity_type == "event" else None,
        "action_url": track_url,
        "deep_link": draft.action_url,
        "url": draft.action_url,
    }
    if draft.payload_json:
        sched_data["digest"] = draft.payload_json

    sched = ScheduledNotification(
        user_id=draft.user_id,
        title=draft.title,
        message=draft.message,
        category=category,
        priority="normal",
        channel=channel_str,
        scheduled_for_utc=sched_time,
        status="pending",
        idempotency_key=f"agent_draft_{draft.id}",
        data=sched_data,
        created_at=datetime.now(timezone.utc),
    )
    db.add(sched)
    db.flush()

    draft.scheduled_notification_id = sched.id
    draft.status = "queued"
    return sched


# ---------------------------------------------------------------------------
# Data Loading Helpers (Events, Artists, Venues)
# ---------------------------------------------------------------------------

def _load_supply_pools(db: Session, now: datetime) -> Dict[str, Any]:
    window_end = now + timedelta(days=45)
    upcoming_events = (
        db.query(Event)
        .filter(
            Event.status == EventStatus.APPROVED,
            Event.start_date > now,
            Event.start_date <= window_end,
        )
        .order_by(Event.start_date.asc())
        .all()
    )
    artists = (
        db.query(ArtistProfile)
        .filter(ArtistProfile.is_approved == True)
        .order_by(desc(ArtistProfile.is_featured), desc(ArtistProfile.is_verified), desc(ArtistProfile.followers_count))
        .limit(60)
        .all()
    )
    artists = [a for a in artists if a.stage_name]

    # Collect approved venues from BusinessProfile / OrganizerProfile and active Venue table
    businesses = (
        db.query(BusinessProfile)
        .filter(BusinessProfile.is_approved == True, BusinessProfile.business_name.isnot(None))
        .order_by(desc(BusinessProfile.is_verified), desc(BusinessProfile.events_count), desc(BusinessProfile.rating))
        .limit(60)
        .all()
    )
    organizers = (
        db.query(OrganizerProfile)
        .filter(OrganizerProfile.is_approved == True, OrganizerProfile.organization_name.isnot(None))
        .order_by(desc(OrganizerProfile.is_featured), desc(OrganizerProfile.events_count))
        .limit(60)
        .all()
    )
    venues_table = (
        db.query(Venue)
        .filter(Venue.is_active == True, Venue.name.isnot(None))
        .limit(60)
        .all()
    )

    venue_entries: List[Dict[str, Any]] = []
    seen_user_ids: Set[int] = set()
    for b in businesses:
        if b.user_id:
            seen_user_ids.add(b.user_id)
        slug_or_id = b.slug or b.user_id or b.id
        venue_entries.append({
            "entity_id": b.id,
            "owner_user_id": b.user_id,
            "name": b.business_name,
            "city": _city_str(b.city),
            "genres": _extract_genres(b.business_type, b.description),
            "description": (b.description or f"Featured nightlife venue in {_city_display(_city_str(b.city))}")[:100],
            "address": b.address or _city_display(_city_str(b.city)),
            "image_url": (b.gallery_images[0] if isinstance(b.gallery_images, list) and b.gallery_images else None),
            "action_url": f"/profiles/{slug_or_id}",
            "score": (b.events_count or 0) * 2 + (5 if b.is_verified else 0) + float(b.rating or 0),
        })
    for o in organizers:
        if o.user_id and o.user_id in seen_user_ids:
            continue
        if o.user_id:
            seen_user_ids.add(o.user_id)
        slug_or_id = o.slug or o.user_id or o.id
        venue_entries.append({
            "entity_id": o.id,
            "owner_user_id": o.user_id,
            "name": o.organization_name,
            "city": _city_str(o.city),
            "genres": _extract_genres(None, o.description),
            "description": (o.description or f"Curated event house in {_city_display(_city_str(o.city))}")[:100],
            "address": o.address or _city_display(_city_str(o.city)),
            "image_url": (o.gallery_images[0] if isinstance(o.gallery_images, list) and o.gallery_images else None),
            "action_url": f"/profiles/{slug_or_id}",
            "score": (o.events_count or 0) * 2 + (5 if o.is_verified else 0) + float(o.rating or 0),
        })
    for v in venues_table:
        venue_entries.append({
            "entity_id": v.id,
            "owner_user_id": None,
            "name": v.name,
            "city": _city_str(v.city),
            "genres": _extract_genres(None, v.category, v.description),
            "description": (v.description or f"{v.category or 'Nightlife venue'} in {_city_display(_city_str(v.city))}")[:100],
            "address": v.address or _city_display(_city_str(v.city)),
            "image_url": v.cover_image or (v.images[0] if isinstance(v.images, list) and v.images else None),
            "action_url": f"/discovery?tab=venue&city={_city_str(v.city)}",
            "score": 3.0 if v.english_friendly else 1.0,
        })

    venue_entries.sort(key=lambda x: x["score"], reverse=True)
    return {
        "events": upcoming_events,
        "artists": artists,
        "venues": venue_entries,
    }


def _event_timing_tier(ev: Event, now: datetime) -> Tuple[int, str]:
    """Classifies upcoming events for the Morning Smart Reminder waterfall."""
    start_dt = _as_utc(ev.start_date) or now
    days_until = (start_dt - now).total_seconds() / 86400.0
    created_dt = _as_utc(getattr(ev, "created_at", None))
    is_new = bool(created_dt and (now - created_dt) <= timedelta(hours=72))

    if days_until <= 1.5:
        return (4, "Happening Tomorrow")
    if days_until <= 3.5:
        return (3, "In 3 Days")
    if days_until <= 7.5:
        return (2, "This Week (7 Days)")
    if is_new:
        return (1, "Just Announced")
    return (0, "Upcoming")


def _format_event_copy(ev: Event, tier_label: str, city_display: str) -> Tuple[str, str]:
    ev_dt = _as_utc(ev.start_date)
    date_str = ev_dt.strftime("%a, %b %d • %H:%M") if ev_dt else "Upcoming"
    venue_label = getattr(ev, "venue_name", None) or (ev.venue.name if getattr(ev, "venue", None) else None) or city_display
    if tier_label == "Happening Tomorrow":
        title = f"Tomorrow in {city_display}: {ev.title}"
        msg = f"{ev.title} kicks off tomorrow ({date_str}) at {venue_label}. Tap to view lineup & tickets."
    elif tier_label == "Just Announced":
        title = f"Just Dropped in {city_display}: {ev.title}"
        msg = f"Fresh event live on Sound It — {ev.title} on {date_str} at {venue_label}."
    elif tier_label in ("In 3 Days", "This Week (7 Days)"):
        title = f"{tier_label}: {ev.title}"
        msg = f"Lock in your plans for {ev.title} in {city_display} ({date_str}) at {venue_label}."
    else:
        title = f"Don't Miss in {city_display}: {ev.title}"
        msg = f"Explore {ev.title} on {date_str} at {venue_label}. Tap for full event details."
    return title[:200], msg


# ---------------------------------------------------------------------------
# ENGINE 1: Morning Smart Reminder (09:00 Local Time, Push + In-App)
# ---------------------------------------------------------------------------

def run_morning_reminder_agent(db: Session, max_users: int = 100) -> Dict[str, Any]:
    configs = ensure_default_agent_configs(db)
    cfg = configs["morning_reminder"]
    now = datetime.now(timezone.utc)

    if not cfg.is_enabled:
        return {"agent": "morning_reminder", "status": "disabled", "drafted": 0}

    supply = _load_supply_pools(db, now)
    upcoming_events: List[Event] = supply["events"]
    artists: List[ArtistProfile] = supply["artists"]
    venues: List[Dict[str, Any]] = supply["venues"]

    if not upcoming_events and not artists and not venues:
        summary = {
            "status": "silent_no_supply",
            "drafted": 0,
            "reason": "No approved events, artists, or venues currently available.",
        }
        cfg.last_run_at = now
        cfg.last_run_summary = summary
        db.commit()
        return {"agent": "morning_reminder", **summary}

    ignore_threshold = int((cfg.config or {}).get("ignore_pause_threshold", 4))
    pause_days = int((cfg.config or {}).get("pause_days", 14))
    dedup_days = int((cfg.config or {}).get("entity_dedup_days", 30))
    weekly_cap = int(cfg.max_per_week or 3)
    day_tag = now.strftime("%Y%m%d")

    users = db.query(User).order_by(User.id.asc()).limit(max_users * 4).all()
    drafted = 0
    skipped_opt_out = 0
    skipped_throttled = 0
    skipped_weekly_cap = 0

    for user in users:
        if drafted >= max_users:
            break
        if not _is_user_active(user) or _role_str(user) in ("admin", "super_admin"):
            continue

        pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == user.id).first()
        if pref:
            if not getattr(pref, "morning_reminders_enabled", True):
                skipped_opt_out += 1
                continue
            if not getattr(pref, "recommendations", True):
                skipped_opt_out += 1
                continue
            if not getattr(pref, "push_enabled", True) and not getattr(pref, "in_app_enabled", True):
                skipped_opt_out += 1
                continue

        eng_profile = _get_or_create_engagement_profile(db, user.id)
        _sync_user_ignore_fatigue(db, user.id, eng_profile, ignore_threshold=ignore_threshold, pause_days=pause_days)
        throttled_until = _as_utc(eng_profile.throttled_until)
        if throttled_until and throttled_until > now:
            skipped_throttled += 1
            continue

        if _morning_weekly_count(db, user.id, days=7) >= weekly_cap:
            skipped_weekly_cap += 1
            continue

        # Already drafted/sent today
        today_key_prefix = f"morning_{day_tag}_u_{user.id}"
        if (
            db.query(AgentMessageDraft.id)
            .filter(AgentMessageDraft.idempotency_key == today_key_prefix)
            .first()
        ):
            continue

        affinity = compute_user_weekly_affinity(db, user.id, window_days=30)
        user_city = affinity["top_city"]
        top_genres = affinity["top_genres"]
        display_city = _city_display(user_city)

        followed_artist_ids = {
            r[0] for r in db.query(ArtistFollow.artist_id).filter(ArtistFollow.user_id == user.id).all()
        }
        viewed_venue_ids = {
            r[0]
            for r in db.query(UserActivityEvent.entity_id)
            .filter(
                UserActivityEvent.user_id == user.id,
                UserActivityEvent.entity_type == "venue",
                UserActivityEvent.entity_id.isnot(None),
            )
            .all()
        }

        chosen: Optional[Dict[str, Any]] = None

        # Step 1 Waterfall: Approved Upcoming Event in User's City (7d / 3d / Tomorrow / Newly published)
        city_events = [
            ev for ev in upcoming_events
            if _city_str(ev.city) == user_city
            and not has_purchased_ticket(db, user.id, ev.id)
            and not _was_entity_sent_recently(db, user.id, "event", ev.id, days=dedup_days)
        ]
        if city_events:
            scored_events = []
            for ev in city_events:
                tier_score, tier_label = _event_timing_tier(ev, now)
                ev_genres = _extract_genres(ev.tags, ev.event_type, ev.title, ev.description)
                g_score = _genre_match_score(top_genres, ev_genres)
                priority_score = (tier_score * 10) + (g_score * 3) + (1 if tier_score > 0 else 0)
                scored_events.append((priority_score, tier_label, ev))
            scored_events.sort(key=lambda x: x[0], reverse=True)
            _, tier_label, pick_ev = scored_events[0]
            title, msg = _format_event_copy(pick_ev, tier_label, display_city)
            slug_or_id = getattr(pick_ev, "slug", None) or pick_ev.id
            chosen = {
                "entity_type": "event",
                "entity_id": pick_ev.id,
                "angle_key": f"morning_city_event_{tier_label.lower().replace(' ', '_')}",
                "title": title,
                "message": msg,
                "action_url": f"/events/{slug_or_id}",
                "reasoning": f"Waterfall Step 1 (City Event · {tier_label}) in {display_city} — '{pick_ev.title}'.",
                "category": "events",
            }

        # Step 2 Waterfall: Artist / DJ Spotlight in User's City matching genres or follows
        if not chosen:
            city_artists = [
                a for a in artists
                if _city_str(a.city) == user_city
                and a.user_id != user.id
                and not _was_entity_sent_recently(db, user.id, "artist", a.id, days=dedup_days)
            ]
            if city_artists:
                scored_artists = []
                for a in city_artists:
                    a_genres = _extract_genres(a.genre_tags, a.genre, a.bio)
                    g_score = _genre_match_score(top_genres, a_genres)
                    follow_bonus = 5 if a.id in followed_artist_ids else 0
                    total = (g_score * 4) + follow_bonus + (2 if a.is_verified else 0) + (a.followers_count or 0) * 0.05
                    scored_artists.append((total, a))
                scored_artists.sort(key=lambda x: x[0], reverse=True)
                pick_a = scored_artists[0][1]
                genre_label = pick_a.genre or (top_genres[0] if top_genres else "Nightlife")
                slug_or_id = pick_a.slug or pick_a.id
                chosen = {
                    "entity_type": "artist",
                    "entity_id": pick_a.id,
                    "angle_key": "morning_city_artist_spotlight",
                    "title": f"{display_city} DJ Spotlight: {pick_a.stage_name}",
                    "message": f"Tune into {pick_a.stage_name} ({genre_label}) in {display_city}. Check out their latest mixes and upcoming sets.",
                    "action_url": f"/artists/{slug_or_id}",
                    "reasoning": f"Waterfall Step 2 (Artist Spotlight in {display_city}) matched genres {top_genres or ['All']}.",
                    "category": "recommendations",
                }

        # Step 3 Waterfall: Active Venue Spotlight in User's City matching browsing history
        if not chosen:
            city_venues = [
                v for v in venues
                if v["city"] == user_city
                and v.get("owner_user_id") != user.id
                and not _was_entity_sent_recently(db, user.id, "venue", v["entity_id"], days=dedup_days)
            ]
            if city_venues:
                scored_venues = []
                for v in city_venues:
                    g_score = _genre_match_score(top_genres, v.get("genres") or [])
                    hist_bonus = 6 if v["entity_id"] in viewed_venue_ids else 0
                    scored_venues.append((hist_bonus + g_score * 3 + float(v.get("score", 0)), v))
                scored_venues.sort(key=lambda x: x[0], reverse=True)
                pick_v = scored_venues[0][1]
                chosen = {
                    "entity_type": "venue",
                    "entity_id": pick_v["entity_id"],
                    "angle_key": "morning_city_venue_spotlight",
                    "title": f"Venue Spotlight in {display_city}: {pick_v['name']}",
                    "message": f"Discover {pick_v['name']} in {display_city} — {pick_v['description']}",
                    "action_url": pick_v["action_url"],
                    "reasoning": f"Waterfall Step 3 (Venue Spotlight in {display_city}) matched browsing/city history.",
                    "category": "recommendations",
                }

        # Step 4 Waterfall: National Fallback (highest-engagement upcoming event or featured artist nationwide)
        if not chosen:
            nat_events = [
                ev for ev in upcoming_events
                if not has_purchased_ticket(db, user.id, ev.id)
                and not _was_entity_sent_recently(db, user.id, "event", ev.id, days=dedup_days)
            ]
            if nat_events:
                nat_events.sort(key=lambda e: ((e.views_count or 0) + (e.tickets_sold or 0) * 5), reverse=True)
                pick_ev = nat_events[0]
                ev_city_disp = _city_display(_city_str(pick_ev.city))
                title, msg = _format_event_copy(pick_ev, "National Highlight", ev_city_disp)
                slug_or_id = getattr(pick_ev, "slug", None) or pick_ev.id
                chosen = {
                    "entity_type": "event",
                    "entity_id": pick_ev.id,
                    "angle_key": "morning_national_event_fallback",
                    "title": title,
                    "message": msg,
                    "action_url": f"/events/{slug_or_id}",
                    "reasoning": f"Waterfall Step 4 (National Fallback) — highest-engagement upcoming event in {ev_city_disp}.",
                    "category": "events",
                }
            else:
                nat_artists = [
                    a for a in artists
                    if a.user_id != user.id
                    and not _was_entity_sent_recently(db, user.id, "artist", a.id, days=dedup_days)
                ]
                if nat_artists:
                    pick_a = nat_artists[0]
                    a_city_disp = _city_display(_city_str(pick_a.city))
                    slug_or_id = pick_a.slug or pick_a.id
                    chosen = {
                        "entity_type": "artist",
                        "entity_id": pick_a.id,
                        "angle_key": "morning_national_artist_fallback",
                        "title": f"Featured Artist: {pick_a.stage_name}",
                        "message": f"Explore {pick_a.stage_name} ({pick_a.genre or 'DJ / Artist'}) in {a_city_disp} on Sound It.",
                        "action_url": f"/artists/{slug_or_id}",
                        "reasoning": f"Waterfall Step 4 (National Artist Fallback) — featured artist in {a_city_disp}.",
                        "category": "recommendations",
                    }

        if not chosen:
            continue

        sched_utc, local_hour = _compute_target_morning_utc(user, cfg.default_send_hour)
        draft = _persist_and_maybe_queue_draft(
            db,
            cfg,
            user,
            angle_key=chosen["angle_key"],
            entity_type=chosen["entity_type"],
            entity_id=chosen["entity_id"],
            idempotency_key=today_key_prefix,
            title=chosen["title"],
            message=chosen["message"],
            action_url=chosen["action_url"],
            reasoning=chosen["reasoning"],
            scheduled_for_utc=sched_utc,
            local_send_hour=local_hour,
            category=chosen["category"],
            city=user_city,
        )
        if draft:
            drafted += 1

    summary = {
        "status": "ok",
        "mode": cfg.mode,
        "drafted": drafted,
        "skipped_opt_out": skipped_opt_out,
        "skipped_throttled": skipped_throttled,
        "skipped_weekly_cap": skipped_weekly_cap,
    }
    cfg.last_run_at = now
    cfg.last_run_summary = summary
    db.commit()
    return {"agent": "morning_reminder", **summary}


# ---------------------------------------------------------------------------
# ENGINE 2: Weekly Personalized City Digest (Thursday 09:00 Local, Email + Push)
# ---------------------------------------------------------------------------

def _build_weekly_digest_items(
    user: User,
    affinity: Dict[str, Any],
    supply: Dict[str, Any],
    now: datetime,
) -> Dict[str, List[Dict[str, Any]]]:
    """Selects up to 5 curated recommendations: 2 events + 2 artists + 1 venue."""
    user_city = affinity["top_city"]
    top_genres = affinity["top_genres"]

    events: List[Event] = supply["events"]
    artists: List[ArtistProfile] = supply["artists"]
    venues: List[Dict[str, Any]] = supply["venues"]

    # 1. Up to 2 Upcoming Events (user city first, nationwide top-up)
    city_events = [e for e in events if _city_str(e.city) == user_city]
    other_events = [e for e in events if _city_str(e.city) != user_city]
    city_events.sort(
        key=lambda e: (_genre_match_score(top_genres, _extract_genres(e.tags, e.event_type, e.title)), (e.views_count or 0)),
        reverse=True,
    )
    selected_events = (city_events + other_events)[:2]

    event_cards: List[Dict[str, Any]] = []
    for ev in selected_events:
        ev_dt = _as_utc(ev.start_date)
        date_str = ev_dt.strftime("%a, %b %d • %H:%M") if ev_dt else "Upcoming"
        ev_city = _city_display(_city_str(ev.city))
        venue_name = getattr(ev, "venue_name", None) or (ev.venue.name if getattr(ev, "venue", None) else None) or ev_city
        slug_or_id = getattr(ev, "slug", None) or ev.id
        event_cards.append({
            "id": ev.id,
            "title": ev.title,
            "subtitle": f"{date_str} • {venue_name}",
            "meta": f"{ev.event_type or 'Nightlife'} • {ev_city}",
            "image_url": getattr(ev, "flyer_image", None),
            "action_url": f"/events/{slug_or_id}",
        })

    # 2. Up to 2 DJs / Artists (city + genre match first, nationwide top-up)
    city_artists = [a for a in artists if _city_str(a.city) == user_city and a.user_id != user.id]
    other_artists = [a for a in artists if _city_str(a.city) != user_city and a.user_id != user.id]
    city_artists.sort(
        key=lambda a: (
            _genre_match_score(top_genres, _extract_genres(a.genre_tags, a.genre, a.bio)),
            a.followers_count or 0,
        ),
        reverse=True,
    )
    selected_artists = (city_artists + other_artists)[:2]

    artist_cards: List[Dict[str, Any]] = []
    for a in selected_artists:
        a_city = _city_display(_city_str(a.city))
        slug_or_id = a.slug or a.id
        artist_cards.append({
            "id": a.id,
            "title": a.stage_name,
            "subtitle": (a.bio or f"{a.genre or 'DJ / Performer'} on Sound It")[:95],
            "meta": f"{a.genre or 'Nightlife'} • {a_city}",
            "image_url": a.user.avatar_url if getattr(a, "user", None) else None,
            "action_url": f"/artists/{slug_or_id}",
        })

    # 3. 1 Featured Venue (city first, nationwide fallback)
    city_venues = [v for v in venues if v["city"] == user_city and v.get("owner_user_id") != user.id]
    other_venues = [v for v in venues if v["city"] != user_city and v.get("owner_user_id") != user.id]
    selected_venues = (city_venues + other_venues)[:1]

    venue_cards: List[Dict[str, Any]] = []
    for v in selected_venues:
        v_city = _city_display(v["city"])
        venue_cards.append({
            "id": v["entity_id"],
            "title": v["name"],
            "subtitle": v["description"],
            "meta": f"{v['address']} • {v_city}",
            "image_url": v.get("image_url"),
            "action_url": v["action_url"],
        })

    return {
        "events": event_cards,
        "artists": artist_cards,
        "venues": venue_cards,
    }


def run_weekly_digest_agent(db: Session, max_users: int = 150) -> Dict[str, Any]:
    configs = ensure_default_agent_configs(db)
    cfg = configs["weekly_digest"]
    now = datetime.now(timezone.utc)

    if not cfg.is_enabled:
        return {"agent": "weekly_digest", "status": "disabled", "drafted": 0}

    supply = _load_supply_pools(db, now)
    if not supply["events"] and not supply["artists"] and not supply["venues"]:
        summary = {
            "status": "silent_no_supply",
            "drafted": 0,
            "reason": "No approved events, artists, or venues available for digest.",
        }
        cfg.last_run_at = now
        cfg.last_run_summary = summary
        db.commit()
        return {"agent": "weekly_digest", **summary}

    iso_year, iso_week, _ = now.isocalendar()
    week_tag = f"{iso_year}_W{iso_week:02d}"
    send_weekday = int((cfg.config or {}).get("send_weekday", 3))  # Thursday

    users = db.query(User).order_by(User.id.asc()).limit(max_users * 4).all()
    drafted = 0
    skipped_opt_out = 0

    for user in users:
        if drafted >= max_users:
            break
        if not _is_user_active(user) or _role_str(user) in ("admin", "super_admin"):
            continue

        pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == user.id).first()
        if pref:
            if not getattr(pref, "weekly_digest_enabled", True):
                skipped_opt_out += 1
                continue
            if not getattr(pref, "email_enabled", True) and not getattr(pref, "push_enabled", True):
                skipped_opt_out += 1
                continue

        eng_profile = _get_or_create_engagement_profile(db, user.id)
        throttled_until = _as_utc(eng_profile.throttled_until)
        if throttled_until and throttled_until > now:
            continue

        idemp_key = f"weekly_digest_{week_tag}_u_{user.id}"
        if db.query(AgentMessageDraft.id).filter(AgentMessageDraft.idempotency_key == idemp_key).first():
            continue

        affinity = compute_user_weekly_affinity(db, user.id, window_days=30)
        city_key = affinity["top_city"]
        city_disp = _city_display(city_key)
        top_genres = affinity["top_genres"]

        digest_items = _build_weekly_digest_items(user, affinity, supply, now)
        total_items = len(digest_items["events"]) + len(digest_items["artists"]) + len(digest_items["venues"])
        if total_items == 0:
            continue

        first_event_title = digest_items["events"][0]["title"] if digest_items["events"] else None
        first_artist_name = digest_items["artists"][0]["title"] if digest_items["artists"] else None
        title = f"Your Weekly {city_disp} Digest"
        highlights = [x for x in [first_event_title, first_artist_name] if x]
        msg = (
            f"Thursday picks for {city_disp}: {', '.join(highlights)} + {total_items} curated nightlife spots on Sound It."
            if highlights
            else f"{total_items} handpicked events, DJs, and venues in {city_disp} this week."
        )

        primary_action = (
            digest_items["events"][0]["action_url"]
            if digest_items["events"]
            else (digest_items["artists"][0]["action_url"] if digest_items["artists"] else "/discovery")
        )
        primary_entity_type = "event" if digest_items["events"] else ("artist" if digest_items["artists"] else "venue")
        primary_entity_id = (
            digest_items["events"][0]["id"]
            if digest_items["events"]
            else (digest_items["artists"][0]["id"] if digest_items["artists"] else None)
        )

        sched_utc, local_hour = _compute_thursday_send_utc(user, cfg.default_send_hour, target_weekday=send_weekday)
        draft = _persist_and_maybe_queue_draft(
            db,
            cfg,
            user,
            angle_key=f"weekly_digest_{city_key}",
            entity_type=primary_entity_type,
            entity_id=primary_entity_id,
            idempotency_key=idemp_key,
            title=title,
            message=msg,
            action_url=primary_action,
            reasoning=(
                f"Thursday 09:00 digest for {city_disp} ({len(digest_items['events'])} events, "
                f"{len(digest_items['artists'])} DJs/artists, {len(digest_items['venues'])} venue; "
                f"top affinity={affinity['top_entity_preference']}, genres={top_genres or ['All']})."
            ),
            scheduled_for_utc=sched_utc,
            local_send_hour=local_hour,
            category="weekly_digest",
            city=city_key,
            payload_json={
                "city": city_key,
                "city_display": city_disp,
                "top_genres": top_genres,
                "digest_items": digest_items,
            },
        )
        if draft:
            drafted += 1

    summary = {
        "status": "ok",
        "mode": cfg.mode,
        "drafted": drafted,
        "skipped_opt_out": skipped_opt_out,
        "schedule": "Thursday 09:00 local",
    }
    cfg.last_run_at = now
    cfg.last_run_summary = summary
    db.commit()
    return {"agent": "weekly_digest", **summary}


# ---------------------------------------------------------------------------
# Click Attribution, Cycle Runner, & Admin Mission Control
# ---------------------------------------------------------------------------

def record_agent_interaction(
    db: Session,
    user_id: int,
    *,
    draft_id: Optional[int] = None,
    in_app_notification_id: Optional[int] = None,
    event: str = "clicked",
) -> Optional[AgentMessageDraft]:
    """
    Records notification opens/clicks on an AgentMessageDraft, resets 4-ignore fatigue
    throttling, updates UserEngagementProfile, and logs `notification_click` (+3).
    """
    now = datetime.now(timezone.utc)
    draft: Optional[AgentMessageDraft] = None

    if draft_id:
        draft = db.query(AgentMessageDraft).filter(AgentMessageDraft.id == draft_id).first()
    elif in_app_notification_id:
        draft = (
            db.query(AgentMessageDraft)
            .filter(AgentMessageDraft.in_app_notification_id == in_app_notification_id)
            .first()
        )
        if not draft:
            notif = db.query(Notification).filter(Notification.id == in_app_notification_id).first()
            if notif and isinstance(notif.data, dict) and notif.data.get("agent_draft_id"):
                draft = (
                    db.query(AgentMessageDraft)
                    .filter(AgentMessageDraft.id == int(notif.data["agent_draft_id"]))
                    .first()
                )

    if not draft or draft.user_id != user_id:
        return None

    changed_open = False
    changed_click = False
    if not draft.opened_at:
        draft.opened_at = now
        changed_open = True
    if event == "clicked" and not draft.clicked_at:
        draft.clicked_at = now
        changed_click = True
    draft.status = "clicked" if draft.clicked_at else "opened"

    eng = _get_or_create_engagement_profile(db, user_id)
    if changed_open:
        eng.total_opened = (eng.total_opened or 0) + 1
    if changed_click:
        eng.total_clicked = (eng.total_clicked or 0) + 1
        eng.last_clicked_at = now

    eng.consecutive_ignored = 0
    eng.throttled_until = None

    topic_map = {
        "event": "events",
        "artist": "artists",
        "venue": "venues",
        "business": "venues",
    }
    topic = topic_map.get(draft.entity_type or "")
    if topic:
        topics = dict(eng.preferred_topics or {})
        boost = 3.0 if changed_click else 0.75
        topics[topic] = round(float(topics.get(topic, 0.0)) + boost, 2)
        eng.preferred_topics = topics

    db.commit()
    db.refresh(draft)

    if changed_click:
        try:
            track_activity(
                db,
                user_id=user_id,
                action_type="notification_click",
                entity_type=draft.entity_type or "event",
                entity_id=draft.entity_id,
                city=draft.city,
                metadata={"draft_id": draft.id, "agent_key": draft.agent_key},
                dedup_window_minutes=0,
            )
        except Exception:
            pass

    return draft


def run_autonomous_agents_cycle(db: Session, agent_key: Optional[str] = None) -> Dict[str, Any]:
    ensure_default_agent_configs(db)
    results: Dict[str, Any] = {}
    order = [agent_key] if agent_key else ["morning_reminder", "weekly_digest"]

    for key in order:
        try:
            if key == "morning_reminder":
                results[key] = run_morning_reminder_agent(db)
            elif key == "weekly_digest":
                results[key] = run_weekly_digest_agent(db)
        except Exception as exc:
            try:
                db.rollback()
            except Exception:
                pass
            logger.exception(f"Engine '{key}' failed: {exc}")
            results[key] = {"agent": key, "status": "error", "error": str(exc)[:200]}

    return {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "agents": results,
    }


def approve_and_dispatch_draft(db: Session, draft_id: int, immediate: bool = True) -> Dict[str, Any]:
    draft = db.query(AgentMessageDraft).filter(AgentMessageDraft.id == draft_id).first()
    if not draft:
        raise ValueError(f"Draft #{draft_id} not found")
    if draft.status not in ("draft", "rejected"):
        raise ValueError(f"Draft #{draft_id} is already '{draft.status}'")

    category = "weekly_digest" if draft.agent_key == "weekly_digest" else "recommendations"
    sched = _enqueue_draft_to_scheduled_notification(db, draft, category=category, immediate=immediate)
    db.commit()

    delivered_now = False
    if immediate:
        from services.notification_worker import process_single_scheduled_notification
        delivered_now = process_single_scheduled_notification(db, sched)
        db.refresh(draft)

    return {
        "draft_id": draft.id,
        "status": draft.status,
        "scheduled_notification_id": sched.id,
        "delivered_now": delivered_now,
    }


def reject_draft(db: Session, draft_id: int) -> Dict[str, Any]:
    draft = db.query(AgentMessageDraft).filter(AgentMessageDraft.id == draft_id).first()
    if not draft:
        raise ValueError(f"Draft #{draft_id} not found")
    draft.status = "rejected"
    db.commit()
    return {"draft_id": draft.id, "status": "rejected"}


def get_agents_mission_control_overview(db: Session) -> Dict[str, Any]:
    configs = ensure_default_agent_configs(db)
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)

    # Live metrics requested for Broadcasts & Alerts header:
    # 1) Active Subscribers, 2) User Clicks Tracked (7d), 3) Morning Reminders Queued, 4) Weekly Digests Queued
    active_users = db.query(User).all()
    opted_out_ids = {
        p.user_id
        for p in db.query(NotificationPreference).all()
        if (
            not getattr(p, "morning_reminders_enabled", True)
            and not getattr(p, "weekly_digest_enabled", True)
        )
        or (
            not getattr(p, "push_enabled", True)
            and not getattr(p, "email_enabled", True)
            and not getattr(p, "in_app_enabled", True)
        )
    }
    active_subscribers = sum(
        1 for u in active_users
        if _is_user_active(u)
        and _role_str(u) not in ("admin", "super_admin")
        and u.id not in opted_out_ids
    )

    user_clicks_tracked_7d = int(
        db.query(func.count(UserActivityEvent.id))
        .filter(UserActivityEvent.created_at >= week_ago)
        .scalar()
        or 0
    )

    morning_reminders_queued = int(
        db.query(func.count(AgentMessageDraft.id))
        .filter(
            AgentMessageDraft.agent_key == "morning_reminder",
            AgentMessageDraft.status.in_(["draft", "queued"]),
        )
        .scalar()
        or 0
    )

    weekly_digests_queued = int(
        db.query(func.count(AgentMessageDraft.id))
        .filter(
            AgentMessageDraft.agent_key == "weekly_digest",
            AgentMessageDraft.status.in_(["draft", "queued"]),
        )
        .scalar()
        or 0
    )

    agents_payload = []
    total_sent_all = 0
    total_opened_all = 0
    total_clicked_all = 0
    total_preview_drafts = 0

    for spec in DEFAULT_AGENT_SPECS:
        key = spec["agent_key"]
        cfg = configs[key]

        preview_count = int(
            db.query(func.count(AgentMessageDraft.id))
            .filter(AgentMessageDraft.agent_key == key, AgentMessageDraft.status == "draft")
            .scalar()
            or 0
        )
        queued_count = int(
            db.query(func.count(AgentMessageDraft.id))
            .filter(AgentMessageDraft.agent_key == key, AgentMessageDraft.status.in_(["draft", "queued"]))
            .scalar()
            or 0
        )
        sent_count = int(
            db.query(func.count(AgentMessageDraft.id))
            .filter(AgentMessageDraft.agent_key == key, AgentMessageDraft.status.in_(["sent", "opened", "clicked"]))
            .scalar()
            or 0
        )
        opened_count = int(
            db.query(func.count(AgentMessageDraft.id))
            .filter(AgentMessageDraft.agent_key == key, AgentMessageDraft.opened_at.isnot(None))
            .scalar()
            or 0
        )
        clicked_count = int(
            db.query(func.count(AgentMessageDraft.id))
            .filter(AgentMessageDraft.agent_key == key, AgentMessageDraft.clicked_at.isnot(None))
            .scalar()
            or 0
        )

        total_preview_drafts += preview_count
        total_sent_all += sent_count
        total_opened_all += opened_count
        total_clicked_all += clicked_count

        ctr = round((clicked_count / sent_count) * 100, 1) if sent_count > 0 else 0.0
        open_rate = round((opened_count / sent_count) * 100, 1) if sent_count > 0 else 0.0

        agents_payload.append({
            "agent_key": cfg.agent_key,
            "name": cfg.name,
            "description": cfg.description,
            "schedule_label": "Daily 09:00 local time" if key == "morning_reminder" else "Thursday 09:00 local time",
            "is_enabled": cfg.is_enabled,
            "mode": cfg.mode,
            "default_send_hour": cfg.default_send_hour,
            "max_per_week": cfg.max_per_week,
            "cooldown_days": cfg.cooldown_days,
            "channels": cfg.channels or [],
            "last_run_at": cfg.last_run_at.isoformat() if cfg.last_run_at else None,
            "last_run_summary": cfg.last_run_summary,
            "metrics": {
                "preview_drafts": preview_count,
                "queued": queued_count,
                "sent": sent_count,
                "opened": opened_count,
                "clicked": clicked_count,
                "open_rate_pct": open_rate,
                "ctr_pct": ctr,
            },
        })

    msg_modes = {configs[k].mode for k in ("morning_reminder", "weekly_digest")}
    global_mode = "autopilot" if msg_modes == {"autopilot"} else ("preview" if msg_modes == {"preview"} else "mixed")

    throttled_users = int(
        db.query(func.count(UserEngagementProfile.id))
        .filter(UserEngagementProfile.throttled_until > now)
        .scalar()
        or 0
    )

    return {
        "global_mode": global_mode,
        "live_metrics": {
            "active_subscribers": active_subscribers,
            "user_clicks_tracked_7d": user_clicks_tracked_7d,
            "morning_reminders_queued": morning_reminders_queued,
            "weekly_digests_queued": weekly_digests_queued,
            "auto_throttled_users": throttled_users,
        },
        "telemetry": {
            "pending_preview_drafts": total_preview_drafts,
            "total_sent": total_sent_all,
            "total_opened": total_opened_all,
            "total_clicked": total_clicked_all,
            "overall_ctr_pct": round((total_clicked_all / total_sent_all) * 100, 1) if total_sent_all > 0 else 0.0,
            "overall_open_rate_pct": round((total_opened_all / total_sent_all) * 100, 1) if total_sent_all > 0 else 0.0,
            "auto_throttled_users": throttled_users,
        },
        "agents": agents_payload,
    }
