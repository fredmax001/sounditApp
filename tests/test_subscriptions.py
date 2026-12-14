"""
Subscription System Test
Tests core subscription functionality against an isolated in-memory DB.
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret")

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from models import Base, SubscriptionPlanConfig, UserRole, SubscriptionPlan


def _seed(db):
    """Seed the 6 active plan configs (single tier per role x monthly/yearly)."""
    plans = [
        # (role, plan_type, monthly_price, yearly_price)
        (UserRole.BUSINESS, SubscriptionPlan.PREMIUM, 200.0, 1800.0),
        (UserRole.ARTIST, SubscriptionPlan.PREMIUM, 99.0, 990.0),
        (UserRole.VENDOR, SubscriptionPlan.PREMIUM, 150.0, 1500.0),
    ]
    for role, plan_type, monthly, yearly in plans:
        is_premium = plan_type == SubscriptionPlan.PREMIUM
        db.add(SubscriptionPlanConfig(
            role=role, plan_type=plan_type, billing_period="monthly",
            price=monthly, duration_days=30, is_active=True,
            verified_badge=is_premium,
        ))
        db.add(SubscriptionPlanConfig(
            role=role, plan_type=plan_type, billing_period="yearly",
            price=yearly, duration_days=365, is_active=True,
            verified_badge=is_premium,
        ))
    db.commit()


def test_subscription_plans():
    """Test that subscription plans are properly seeded (1 tier per role x monthly + yearly)."""
    from subscription_config import get_all_plans_for_role, get_plan_yearly_price

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    db = sessionmaker(bind=engine)()
    try:
        _seed(db)

        # 3 roles x 1 tier x 2 billing periods = 6 configs
        total_plans = db.query(SubscriptionPlanConfig).count()
        assert total_plans == 6, f"Expected 6 plan configs, got {total_plans}"

        business_plans = db.query(SubscriptionPlanConfig).filter(
            SubscriptionPlanConfig.role == UserRole.BUSINESS,
            SubscriptionPlanConfig.is_active == True,
        ).all()
        assert len(business_plans) == 2  # 1 tier x 2 periods

        monthly = {p.plan_type: p for p in business_plans if p.billing_period == "monthly"}
        yearly = {p.plan_type: p for p in business_plans if p.billing_period == "yearly"}

        assert monthly[SubscriptionPlan.PREMIUM].price == 200.0
        assert yearly[SubscriptionPlan.PREMIUM].price == 1800.0
        assert yearly[SubscriptionPlan.PREMIUM].duration_days == 365
        assert monthly[SubscriptionPlan.PREMIUM].verified_badge == True

        # Hardcoded config helpers must also return 1 tier for business/organizer
        biz_cfg = get_all_plans_for_role("business")
        assert len(biz_cfg) == 1
        assert biz_cfg[0]["type"] == "premium"
        assert biz_cfg[0]["price"] == 200.0
        assert get_plan_yearly_price("business", "premium") == 1800.0
        assert len(get_all_plans_for_role("organizer")) == 1

        print("[PASS] All subscription plan tests passed!")
    finally:
        db.close()


if __name__ == "__main__":
    test_subscription_plans()
