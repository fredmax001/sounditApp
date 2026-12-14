"""
Automated Test Suite for Sound It User Notification Engines & Click-Tracking Affinity:
1. Provider Activation Coach removed & purged automatically; no profile-completion spam.
2. Only 2 focused engines exist: morning_reminder (09:00 Push+InApp) & weekly_digest (Thu 09:00 Email+Push, Email On).
3. Click tracking (user_activity_events) exact weights & city_filter_change preferred_city update + 30-day rolling affinity.
4. Morning Smart Reminder waterfall (City Event -> City Artist -> City Venue -> National Fallback).
5. Morning Reminder rules: 30-day entity dedup, max 3/week cap, 14-day pause after 4 consecutive ignores, reset on click.
6. Weekly Personalized City Digest (2 events + 2 artists + 1 venue) & Dark-Mode HTML email rendering.
"""
from datetime import datetime, timedelta, timezone
try:
    import pytest
except ImportError:  # Allow running directly without pytest installed
    pytest = None
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from models import (
    Base,
    User,
    UserRole,
    City,
    Event,
    EventStatus,
    ArtistProfile,
    BusinessProfile,
    NotificationPreference,
    AgentConfiguration,
    AgentMessageDraft,
    UserEngagementProfile,
    UserActivityEvent,
    ScheduledNotification,
)
from services.activity_tracker import track_activity
from services.interest_engine import compute_user_weekly_affinity
from services.engagement_agents import (
    ensure_default_agent_configs,
    run_morning_reminder_agent,
    run_weekly_digest_agent,
    record_agent_interaction,
    approve_and_dispatch_draft,
    get_agents_mission_control_overview,
)
from email_service import render_weekly_digest_email_html


if pytest:
    @pytest.fixture()
    def db():
        engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=engine)
        Session = sessionmaker(bind=engine)
        session = Session()
        try:
            yield session
        finally:
            session.close()


def _make_user(db, email, role=UserRole.USER, city="shanghai", days_ago=5, tz="Asia/Shanghai"):
    u = User(
        email=email,
        first_name=email.split("@")[0].title(),
        role=role,
        preferred_city=City(city) if city else None,
        preferred_language="en",
        timezone=tz,
        created_at=datetime.now(timezone.utc) - timedelta(days=days_ago),
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def test_purge_legacy_engines_and_two_engines_default(db):
    fan = _make_user(db, "fan@example.com")
    artist_user = _make_user(db, "incomplete_dj@example.com", role=UserRole.ARTIST)

    # Seed legacy engine config, queued notification & draft
    db.add(AgentConfiguration(agent_key="legacy_coach", name="Legacy Coach"))
    legacy_sched = ScheduledNotification(
        user_id=artist_user.id,
        title="Complete profile",
        message="Please complete profile",
        category="reengagement",
        channel="all",
        scheduled_for_utc=datetime.now(timezone.utc),
        status="pending",
    )
    db.add(legacy_sched)
    db.flush()
    db.add(
        AgentMessageDraft(
            agent_key="legacy_coach",
            user_id=artist_user.id,
            angle_key="coach_1",
            title="Complete profile",
            message="Please complete profile",
            status="queued",
            scheduled_notification_id=legacy_sched.id,
        )
    )
    db.commit()
    legacy_sched_id = legacy_sched.id

    overview = get_agents_mission_control_overview(db)
    keys = [a["agent_key"] for a in overview["agents"]]
    assert keys == ["morning_reminder", "weekly_digest"]

    # legacy draft & scheduled notification must be purged completely
    assert db.query(AgentMessageDraft).filter(AgentMessageDraft.agent_key == "legacy_coach").count() == 0
    assert db.query(ScheduledNotification).filter(ScheduledNotification.id == legacy_sched_id).count() == 0

    digest_cfg = next(a for a in overview["agents"] if a["agent_key"] == "weekly_digest")
    assert "email" in digest_cfg["channels"]
    assert "push" in digest_cfg["channels"]
    assert digest_cfg["default_send_hour"] == 9


def test_click_tracking_weights_and_rolling_affinity(db):
    user = _make_user(db, "clicker@example.com", city="beijing")

    e1 = track_activity(db, user.id, "view_event", "event", 101, city="beijing", genres=["R&B"])
    e2 = track_activity(db, user.id, "save_event", "event", 101, city="beijing", genres=["R&B"])
    e3 = track_activity(db, user.id, "ticket_click", "event", 101, city="beijing", genres=["R&B"])
    e4 = track_activity(db, user.id, "view_artist", "artist", 201, city="shanghai", genres=["Afrobeats"])
    e5 = track_activity(db, user.id, "follow_artist", "artist", 201, city="shanghai", genres=["Afrobeats"])
    e6 = track_activity(db, user.id, "view_venue", "venue", 301, city="shanghai", genres=["Afrobeats"])
    e7 = track_activity(db, user.id, "follow_venue", "venue", 301, city="shanghai", genres=["Afrobeats"])
    e8 = track_activity(db, user.id, "notification_click", "event", 101, city="shanghai", genres=["Afrobeats"])

    assert e1.weight == 2.0
    assert e2.weight == 5.0
    assert e3.weight == 5.0
    assert e4.weight == 2.0
    assert e5.weight == 5.0
    assert e6.weight == 2.0
    assert e7.weight == 5.0
    assert e8.weight == 3.0

    # Changing city filter updates user's preferred_city
    track_activity(db, user.id, "city_filter_change", "city", city="shanghai")
    db.refresh(user)
    assert user.preferred_city == City.SHANGHAI

    affinity = compute_user_weekly_affinity(db, user.id, window_days=30)
    assert affinity["top_city"] == "shanghai"
    assert affinity["top_entity_preference"] in ("events", "artists")
    assert "Afrobeats" in affinity["top_genres"]


def test_morning_reminder_waterfall_and_dedup_caps_and_4_ignore_pause(db):
    fan = _make_user(db, "nightlife@example.com", city="shanghai")
    org = _make_user(db, "org@example.com", role=UserRole.BUSINESS, city="shanghai")

    # Seed upcoming event in Shanghai happening tomorrow
    ev = Event(
        organizer_id=org.id,
        title="Shanghai Afro Night",
        city=City.SHANGHAI,
        start_date=datetime.now(timezone.utc) + timedelta(hours=20),
        status=EventStatus.APPROVED,
        tags=["Afrobeats"],
    )
    db.add(ev)

    # Seed approved artist and venue in Shanghai
    dj = ArtistProfile(
        user_id=_make_user(db, "dj@example.com", role=UserRole.ARTIST, city="shanghai").id,
        stage_name="DJ Shanghai Vibes",
        genre="Afrobeats",
        city=City.SHANGHAI,
        is_approved=True,
    )
    db.add(dj)
    bp = BusinessProfile(
        user_id=org.id,
        business_name="Studio Lounge",
        description="Premier nightlife venue",
        city=City.SHANGHAI,
        is_approved=True,
    )
    db.add(bp)
    db.commit()

    # Run 1: picks Waterfall Step 1 (Upcoming Event in User's City)
    res1 = run_morning_reminder_agent(db)
    assert res1["drafted"] >= 1
    d1 = db.query(AgentMessageDraft).filter(AgentMessageDraft.user_id == fan.id).first()
    assert d1 is not None
    assert d1.entity_type == "event"
    assert d1.entity_id == ev.id
    assert d1.action_url.startswith("/events/")

    # Allow fan to receive another draft on subsequent simulated days (keep org/dj deduped on today's idemp key)
    d1.idempotency_key = "morning_day1"
    d1.created_at = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()

    # Run 2: same event is deduped for 30 days -> Waterfall Step 2 picks Artist!
    res2 = run_morning_reminder_agent(db)
    assert res2["drafted"] >= 1
    drafts = db.query(AgentMessageDraft).filter(AgentMessageDraft.user_id == fan.id).order_by(AgentMessageDraft.id.asc()).all()
    assert len(drafts) == 2
    assert drafts[1].entity_type == "artist"
    assert drafts[1].action_url.startswith("/artists/")

    drafts[1].idempotency_key = "morning_day2"
    db.commit()

    # Run 3: event & artist deduped -> Waterfall Step 3 picks Venue!
    res3 = run_morning_reminder_agent(db)
    assert res3["drafted"] >= 1
    drafts = db.query(AgentMessageDraft).filter(AgentMessageDraft.user_id == fan.id).order_by(AgentMessageDraft.id.asc()).all()
    assert len(drafts) == 3
    assert drafts[2].entity_type == "venue"
    assert drafts[2].action_url.startswith("/profiles/")

    drafts[2].idempotency_key = "morning_day3"
    db.commit()

    # Run 4 within 7 days hits max 3/week cap -> 0 drafted for fan
    res4 = run_morning_reminder_agent(db)
    assert db.query(AgentMessageDraft).filter(AgentMessageDraft.user_id == fan.id).count() == 3
    assert res4["skipped_weekly_cap"] >= 1

    # Simulate 4 consecutive ignored pushes (>24h ago) -> triggers 14-day pause
    for idx in range(3):
        drafts[idx].status = "sent"
        drafts[idx].sent_at = datetime.now(timezone.utc) - timedelta(days=10 + idx)
        drafts[idx].created_at = datetime.now(timezone.utc) - timedelta(days=10 + idx)
    d4 = AgentMessageDraft(
        agent_key="morning_reminder",
        user_id=fan.id,
        angle_key="old_ignored",
        entity_type="event",
        entity_id=999,
        title="Old push",
        message="Old msg",
        status="sent",
        sent_at=datetime.now(timezone.utc) - timedelta(days=15),
        created_at=datetime.now(timezone.utc) - timedelta(days=15),
    )
    db.add(d4)
    db.commit()

    res5 = run_morning_reminder_agent(db)
    assert res5["skipped_throttled"] >= 1
    eng = db.query(UserEngagementProfile).filter(UserEngagementProfile.user_id == fan.id).first()
    assert eng.throttled_until is not None

    # Clicking resets pause immediately and records notification_click (+3)
    record_agent_interaction(db, fan.id, draft_id=drafts[0].id, event="clicked")
    db.refresh(eng)
    assert eng.throttled_until is None
    assert eng.consecutive_ignored == 0
    assert (
        db.query(UserActivityEvent)
        .filter(UserActivityEvent.user_id == fan.id, UserActivityEvent.action_type == "notification_click")
        .count()
        == 1
    )


def test_weekly_digest_and_dark_html_email(db):
    fan = _make_user(db, "digest_fan@example.com", city="shanghai")
    org = _make_user(db, "club@example.com", role=UserRole.BUSINESS, city="shanghai")

    for i in range(3):
        db.add(
            Event(
                organizer_id=org.id,
                title=f"Event #{i + 1}",
                city=City.SHANGHAI,
                start_date=datetime.now(timezone.utc) + timedelta(days=i + 2),
                status=EventStatus.APPROVED,
                tags=["House"],
            )
        )
    for i in range(2):
        au = _make_user(db, f"dj{i}@example.com", role=UserRole.ARTIST, city="shanghai")
        db.add(ArtistProfile(user_id=au.id, stage_name=f"DJ Selector {i + 1}", genre="House", city=City.SHANGHAI, is_approved=True))
    db.add(BusinessProfile(user_id=org.id, business_name="Vault Shanghai", description="House & Techno Lounge", city=City.SHANGHAI, is_approved=True))
    db.commit()

    track_activity(db, fan.id, "view_event", "event", 1, city="shanghai", genres=["House"])

    res = run_weekly_digest_agent(db)
    assert res["drafted"] >= 1

    draft = db.query(AgentMessageDraft).filter(AgentMessageDraft.agent_key == "weekly_digest", AgentMessageDraft.user_id == fan.id).first()
    assert draft is not None
    assert draft.local_send_hour == 9
    assert "email" in draft.channels
    items = draft.payload_json["digest_items"]
    assert len(items["events"]) == 2
    assert len(items["artists"]) == 2
    assert len(items["venues"]) == 1

    html = render_weekly_digest_email_html(
        to_email=fan.email,
        recipient_name=fan.first_name,
        city_display="Shanghai",
        top_genres=["House"],
        digest_items=items,
        draft_id=draft.id,
    )
    assert "#060D06" in html
    assert "#0D160D" in html
    assert "#1E2E1E" in html
    assert "#D4E600" in html
    assert '<meta name="color-scheme" content="dark">' in html
    assert "Notification Preferences" in html
    assert "/unsubscribe" in html
