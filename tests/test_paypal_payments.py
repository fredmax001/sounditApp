"""
Security & Checkout Unit Tests for PayPal & International Card Payments.
Tests server-side pricing, amount/currency capture verification, IDOR guards,
capacity/subscription/ticket/booking activation, replay protection, and fail-closed webhooks.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret")

from database import get_db
from main import app
from models import (
    ArtistProfile,
    Base,
    BookingRequest,
    BookingStatus,
    Event,
    EventStatus,
    OrganizerProfile,
    PayPalTransaction,
    PaymentMethod,
    Subscription,
    SubscriptionPlan,
    SubscriptionStatus,
    TableOrder,
    TableOrderStatus,
    TablePackage,
    Ticket,
    TicketOrder,
    TicketOrderStatus,
    TicketTier,
    User,
    UserRole,
    UserStatus,
    City,
)
from services.paypal_service import cny_to_paypal_amount


@pytest.fixture()
def test_env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine)
    db = TestingSession()

    # Seed users: fan, other_fan, organizer, artist
    fan = User(
        email="fan@test.local",
        username="fan_user",
        first_name="Fan",
        last_name="One",
        password_hash="x",
        role=UserRole.USER,
        status=UserStatus.ACTIVE,
    )
    other_fan = User(
        email="other@test.local",
        username="other_fan",
        first_name="Other",
        last_name="User",
        password_hash="x",
        role=UserRole.USER,
        status=UserStatus.ACTIVE,
    )
    org_user = User(
        email="org@test.local",
        username="org_user",
        first_name="Org",
        last_name="Owner",
        password_hash="x",
        role=UserRole.BUSINESS,
        status=UserStatus.ACTIVE,
    )
    art_user = User(
        email="art@test.local",
        username="art_user",
        first_name="DJ",
        last_name="Max",
        password_hash="x",
        role=UserRole.ARTIST,
        status=UserStatus.ACTIVE,
    )
    db.add_all([fan, other_fan, org_user, art_user])
    db.flush()

    org = OrganizerProfile(user_id=org_user.id, organization_name="SoundClub")
    artist = ArtistProfile(
        user_id=art_user.id,
        stage_name="DJ Max",
        artist_type="dj",
        starting_price=1000.0,
    )
    # Give artist an active subscription so deposit_eligible checks pass
    art_sub = Subscription(
        user_id=art_user.id,
        role=UserRole.ARTIST,
        plan_type=SubscriptionPlan.PREMIUM,
        billing_period="monthly",
        status=SubscriptionStatus.ACTIVE,
        price=99.0,
        start_date=datetime.now(timezone.utc),
        end_date=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db.add_all([org, artist, art_sub])
    db.flush()

    ev = Event(
        organizer_id=org.id,
        title="Shanghai Night",
        event_type="party",
        city=City.SHANGHAI,
        start_date=datetime.now(timezone.utc) + timedelta(days=10),
        status=EventStatus.APPROVED,
        ticket_price=100.0,
        table_allocation_percent=80.0,
        capacity=10,
        tickets_sold=0,
    )
    db.add(ev)
    db.flush()

    tier = TicketTier(
        event_id=ev.id,
        name="Pre Sale",
        price=120.0,
        quantity=5,
        quantity_sold=0,
    )
    pkg = TablePackage(
        business_id=org_user.id,
        event_id=ev.id,
        name="VIP Table",
        price=1000.0,
        ticket_quantity=4,
        total_tables=2,
        is_active=True,
    )
    pending_sub = Subscription(
        user_id=org_user.id,
        role=UserRole.BUSINESS,
        plan_type=SubscriptionPlan.PREMIUM,
        billing_period="monthly",
        status=SubscriptionStatus.PENDING,
        price=200.0,
        payment_reference="SUB-TEST-1",
    )
    booking = BookingRequest(
        artist_id=artist.id,
        requester_id=fan.id,
        event_name="Club Guest Set",
        budget=2000.0,
        agreed_price=2000.0,
        status=BookingStatus.ACCEPTED,
        payment_status="pending",
        contact_name="Fan One",
    )
    db.add_all([tier, pkg, pending_sub, booking])
    db.commit()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    state = {"user": fan}

    from auth import get_current_user

    def override_get_current_user():
        return state["user"]

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user
    client = TestClient(app)

    yield {
        "client": client,
        "db": db,
        "state": state,
        "fan": fan,
        "other_fan": other_fan,
        "org_user": org_user,
        "event": ev,
        "tier": tier,
        "pkg": pkg,
        "pending_sub": pending_sub,
        "booking": booking,
    }

    app.dependency_overrides.clear()
    db.close()


def test_cny_to_usd_conversion():
    assert cny_to_paypal_amount(100.0) == Decimal("14.00")
    # Minimum charge floor 1.00 USD
    assert cny_to_paypal_amount(1.0) == Decimal("1.00")


def test_config_reports_disabled_when_missing_credentials(test_env):
    with patch("api.payments_paypal.is_paypal_configured", return_value=False):
        res = test_env["client"].get("/api/v1/payments/paypal/config")
        assert res.status_code == 200
        assert res.json()["enabled"] is False


def test_ticket_checkout_server_pricing_capture_and_idor(test_env):
    client = test_env["client"]
    ev = test_env["event"]
    tier = test_env["tier"]

    fake_pp_order = {"id": "PP-ORDER-TICKET-1", "status": "CREATED"}

    with patch("api.payments_paypal.is_paypal_configured", return_value=True), \
         patch("api.payments_paypal.create_paypal_order", return_value=fake_pp_order) as mock_create:
        res = client.post(
            "/api/v1/payments/paypal/create-order",
            json={
                "entity_type": "ticket_order",
                "event_id": ev.id,
                "ticket_tier_id": tier.id,
                "quantity": 2,
                "payer_name": "Fan One",
            },
        )
        assert res.status_code == 200
        body = res.json()
        # Server computed 2 * 120 = 240 CNY + 3% international card surcharge (7.20) = 247.20 CNY -> 34.61 USD
        assert body["cny_amount"] == 247.2
        assert mock_create.call_args.kwargs["amount_value"] == Decimal("34.61")
        expected_usd = body["usd_amount"]

    # Another user trying to capture -> 403 IDOR block
    test_env["state"]["user"] = test_env["other_fan"]
    res_idor = client.post(
        "/api/v1/payments/paypal/capture-order",
        json={"paypal_order_id": "PP-ORDER-TICKET-1"},
    )
    assert res_idor.status_code == 403

    # Original user captures, but PayPal reports underpaid USD amount -> 400 fail closed
    test_env["state"]["user"] = test_env["fan"]
    underpaid_capture = {
        "payment_source": {"card": {}},
        "payer": {"email_address": "fan@test.local"},
        "purchase_units": [{
            "payments": {
                "captures": [{
                    "id": "CAP-BAD-1",
                    "status": "COMPLETED",
                    "amount": {"currency_code": "USD", "value": "1.00"},
                }]
            }
        }],
    }
    with patch("api.payments_paypal.capture_paypal_order", return_value=underpaid_capture):
        res_bad = client.post(
            "/api/v1/payments/paypal/capture-order",
            json={"paypal_order_id": "PP-ORDER-TICKET-1"},
        )
        assert res_bad.status_code == 400

    # Valid capture succeeds and mints 2 approved tickets
    valid_capture = {
        "payment_source": {"card": {"brand": "VISA"}},
        "payer": {"email_address": "fan@test.local", "name": {"given_name": "Fan", "surname": "One"}},
        "purchase_units": [{
            "payments": {
                "captures": [{
                    "id": "CAP-TICKET-1",
                    "status": "COMPLETED",
                    "amount": {"currency_code": "USD", "value": str(expected_usd)},
                }]
            }
        }],
    }
    with patch("api.payments_paypal.capture_paypal_order", return_value=valid_capture):
        res_ok = client.post(
            "/api/v1/payments/paypal/capture-order",
            json={"paypal_order_id": "PP-ORDER-TICKET-1"},
        )
        assert res_ok.status_code == 200
        ok_body = res_ok.json()
        assert ok_body["status"] == "completed"
        assert ok_body["tickets_generated"] == 2
        assert ok_body["ticket_code"]

        # Second capture is idempotent and does NOT double-mint
        res_replay = client.post(
            "/api/v1/payments/paypal/capture-order",
            json={"paypal_order_id": "PP-ORDER-TICKET-1"},
        )
        assert res_replay.status_code == 200
        assert res_replay.json()["already_processed"] is True

    db = test_env["db"]
    assert db.query(Ticket).count() == 2
    saved_order = db.query(TicketOrder).order_by(TicketOrder.id.desc()).first()
    assert saved_order.payment_amount == 247.2
    assert saved_order.final_amount == 240.0
    db.refresh(ev)
    assert ev.tickets_sold == 2


def test_subscription_and_table_and_booking_paypal_activation(test_env):
    client = test_env["client"]
    db = test_env["db"]

    # 1. Subscription activation for org_user
    test_env["state"]["user"] = test_env["org_user"]
    sub = test_env["pending_sub"]
    with patch("api.payments_paypal.is_paypal_configured", return_value=True), \
         patch("api.payments_paypal.create_paypal_order", return_value={"id": "PP-SUB-1"}):
        r1 = client.post(
            "/api/v1/payments/paypal/create-order",
            json={"entity_type": "subscription", "subscription_id": sub.id},
        )
        assert r1.status_code == 200
        usd_sub = r1.json()["usd_amount"]

    with patch("api.payments_paypal.capture_paypal_order", return_value={
        "payment_source": {"paypal": {}},
        "payer": {},
        "purchase_units": [{"payments": {"captures": [{"id": "CAP-SUB-1", "status": "COMPLETED", "amount": {"currency_code": "USD", "value": str(usd_sub)}}]}}],
    }):
        r2 = client.post("/api/v1/payments/paypal/capture-order", json={"paypal_order_id": "PP-SUB-1"})
        assert r2.status_code == 200
        assert r2.json()["subscription_status"] == "active"

    # 2. Table order creation + instant approval + guest tickets for fan
    test_env["state"]["user"] = test_env["fan"]
    pkg = test_env["pkg"]
    with patch("api.payments_paypal.is_paypal_configured", return_value=True), \
         patch("api.payments_paypal.create_paypal_order", return_value={"id": "PP-TBL-1"}):
        rt1 = client.post(
            "/api/v1/payments/paypal/create-order",
            json={
                "entity_type": "table_order",
                "package_id": pkg.id,
                "contact_name": "Fan One",
                "contact_phone": "13800000000",
            },
        )
        assert rt1.status_code == 200
        usd_tbl = rt1.json()["usd_amount"]

    with patch("api.payments_paypal.capture_paypal_order", return_value={
        "payment_source": {"card": {}},
        "payer": {},
        "purchase_units": [{"payments": {"captures": [{"id": "CAP-TBL-1", "status": "COMPLETED", "amount": {"currency_code": "USD", "value": str(usd_tbl)}}]}}],
    }):
        rt2 = client.post("/api/v1/payments/paypal/capture-order", json={"paypal_order_id": "PP-TBL-1"})
        assert rt2.status_code == 200
        assert rt2.json()["tickets_generated"] == 4

    # 3. Booking deposit (50% = 1000 CNY) verification
    booking = test_env["booking"]
    with patch("api.payments_paypal.is_paypal_configured", return_value=True), \
         patch("api.payments_paypal.create_paypal_order", return_value={"id": "PP-BOOK-1"}):
        rb1 = client.post(
            "/api/v1/payments/paypal/create-order",
            json={"entity_type": "booking_request", "booking_id": booking.id, "payment_choice": "deposit"},
        )
        assert rb1.status_code == 200
        assert rb1.json()["cny_amount"] == 1000.0
        usd_book = rb1.json()["usd_amount"]

    with patch("api.payments_paypal.capture_paypal_order", return_value={
        "payment_source": {"card": {}},
        "payer": {},
        "purchase_units": [{"payments": {"captures": [{"id": "CAP-BOOK-1", "status": "COMPLETED", "amount": {"currency_code": "USD", "value": str(usd_book)}}]}}],
    }):
        rb2 = client.post("/api/v1/payments/paypal/capture-order", json={"paypal_order_id": "PP-BOOK-1"})
        assert rb2.status_code == 200
        assert rb2.json()["payment_status"] == "verified"

    db.refresh(booking)
    assert booking.payment_status == "verified"
    assert booking.status == BookingStatus.ACCEPTED
    assert booking.payment_amount == 1000.0


def test_webhook_fails_closed_without_valid_signature(test_env):
    client = test_env["client"]
    with patch("api.payments_paypal.verify_webhook_signature", return_value=False):
        res = client.post(
            "/api/v1/payments/paypal/webhook",
            json={"event_type": "PAYMENT.CAPTURE.COMPLETED", "resource": {}},
        )
        assert res.status_code == 401


def test_paypal_return_url_sanitization_and_approve_url(test_env):
    from api.payments_paypal import _sanitize_return_url
    from services.paypal_service import extract_paypal_approve_url

    assert _sanitize_return_url("https://sounditent.com/events/14?paypal_return=ticket_order") == (
        "https://sounditent.com/events/14?paypal_return=ticket_order"
    )
    assert _sanitize_return_url("https://app.sounditent.com/subscriptions?paypal_return=subscription") is not None
    assert _sanitize_return_url("http://sounditent.com/events/14") is None
    assert _sanitize_return_url("https://evil.example/steal") is None
    assert _sanitize_return_url("javascript:alert(1)") is None

    assert extract_paypal_approve_url({
        "links": [
            {"rel": "self", "href": "https://api-m.paypal.com/v2/checkout/orders/O1"},
            {"rel": "approve", "href": "https://www.paypal.com/checkoutnow?token=O1"},
        ]
    }) == "https://www.paypal.com/checkoutnow?token=O1"

    client = test_env["client"]
    test_env["state"]["user"] = test_env["fan"]
    event = test_env["event"]
    tier = test_env["tier"]
    with patch("api.payments_paypal.is_paypal_configured", return_value=True), \
         patch("api.payments_paypal.create_paypal_order", return_value={
             "id": "PP-HOSTED-1",
             "links": [{"rel": "approve", "href": "https://www.paypal.com/checkoutnow?token=PP-HOSTED-1"}],
         }) as mock_create:
        res = client.post(
            "/api/v1/payments/paypal/create-order",
            json={
                "entity_type": "ticket_order",
                "event_id": event.id,
                "ticket_tier_id": tier.id,
                "quantity": 1,
                "return_url": "https://sounditent.com/events/14?paypal_return=ticket_order",
                "cancel_url": "https://evil.example/bad",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["approve_url"] == "https://www.paypal.com/checkoutnow?token=PP-HOSTED-1"
        assert mock_create.call_args.kwargs["return_url"] == "https://sounditent.com/events/14?paypal_return=ticket_order"
        assert mock_create.call_args.kwargs["cancel_url"] is None
