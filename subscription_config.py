"""
Subscription Plans Configuration
Role-based pricing and feature access matrix
"""
from models import UserRole, SubscriptionPlan

# ==================== PRICING CONFIGURATION ====================

SUBSCRIPTION_PRICING = {
    UserRole.BUSINESS.value: {
        SubscriptionPlan.PREMIUM.value: 200.0,
    },
    UserRole.ORGANIZER.value: {
        SubscriptionPlan.PREMIUM.value: 200.0,
    },
    UserRole.VENDOR.value: {
        SubscriptionPlan.PREMIUM.value: 150.0,
    },
    UserRole.ARTIST.value: {
        SubscriptionPlan.PREMIUM.value: 99.0,
    },
}

SUBSCRIPTION_YEARLY_PRICING = {
    UserRole.BUSINESS.value: {
        SubscriptionPlan.PREMIUM.value: 1800.0,
    },
    UserRole.ORGANIZER.value: {
        SubscriptionPlan.PREMIUM.value: 1800.0,
    },
    UserRole.VENDOR.value: {
        SubscriptionPlan.PREMIUM.value: 1500.0,
    },
    UserRole.ARTIST.value: {
        SubscriptionPlan.PREMIUM.value: 990.0,
    },
}

# ==================== FEATURE CONFIGURATION ====================

SUBSCRIPTION_FEATURES = {
    UserRole.BUSINESS.value: {
        SubscriptionPlan.BASIC.value: {
            "name": "Basic",
            "description": "Essential tools for small organizers",
            "event_limit": 5,
            "featured_listing": False,
            "analytics_access": False,
            "priority_support": False,
            "verified_badge": False,
            "homepage_spotlight": False,
            "visibility_rank": 3,
            "features": [
                "Create up to 5 events per month",
                "Upload custom payment QR",
                "Basic event listing",
                "Manual ticket approval",
                "Basic dashboard",
            ],
        },
        SubscriptionPlan.PRO.value: {
            "name": "Pro",
            "description": "Professional tools for growing businesses",
            "event_limit": None,
            "featured_listing": True,
            "analytics_access": True,
            "priority_support": False,
            "verified_badge": False,
            "homepage_spotlight": False,
            "visibility_rank": 2,
            "features": [
                "Unlimited event creation",
                "Featured in category listings",
                "Basic analytics",
                "Medium visibility boost",
                "All Basic features",
            ],
        },
        SubscriptionPlan.PREMIUM.value: {
            "name": "Premium",
            "description": "All-in-one access for businesses and event organizers",
            "event_limit": None,
            "featured_listing": True,
            "analytics_access": True,
            "priority_support": True,
            "verified_badge": True,
            "homepage_spotlight": True,
            "table_reservations": True,
            "event_booths": True,
            "visibility_rank": 1,
            "features": [
                "Unlimited event creation",
                "Table reservations & VIP booths",
                "Ticket sales & QR check-in scanner",
                "Homepage spotlight & featured listing",
                "Advanced analytics & promo codes",
                "Verified badge & priority support",
            ],
        },
    },
    UserRole.VENDOR.value: {
        SubscriptionPlan.PREMIUM.value: {
            "name": "Premium",
            "description": "Maximum exposure for top vendors",
            "portfolio_limit": None,
            "featured_listing": True,
            "analytics_access": True,
            "priority_support": True,
            "verified_badge": False,
            "homepage_spotlight": True,
            "event_booths": True,
            "visibility_rank": 1,
            "features": [
                "Homepage spotlight",
                "Top search placement",
                "Unlimited portfolio",
                "Analytics",
                "Priority support",
                "Event booths",
            ],
        },
    },
    UserRole.ARTIST.value: {
        SubscriptionPlan.PREMIUM.value: {
            "name": "Premium",
            "description": "Elite status for professional artists",
            "media_limit": None,
            "featured_listing": True,
            "analytics_access": True,
            "priority_support": True,
            "verified_badge": False,
            "homepage_spotlight": True,
            "can_receive_deposits": True,
            "visibility_rank": 1,
            "features": [
                "Homepage spotlight",
                "Top ranking in search",
                "Unlimited media uploads",
                "Priority booking access",
                "Receive booking deposits",
                "Analytics access",
            ],
        },
    },
}

# Organizer mirrors Business configuration
SUBSCRIPTION_FEATURES[UserRole.ORGANIZER.value] = SUBSCRIPTION_FEATURES[UserRole.BUSINESS.value]


def get_plan_price(role, plan_type):
    return SUBSCRIPTION_PRICING.get(role, {}).get(plan_type, 0.0)


def get_plan_yearly_price(role, plan_type):
    yearly = SUBSCRIPTION_YEARLY_PRICING.get(role, {}).get(plan_type)
    if yearly is not None:
        return yearly
    return round(get_plan_price(role, plan_type) * 10, 2)


def get_plan_features(role, plan_type):
    return SUBSCRIPTION_FEATURES.get(role, {}).get(plan_type, {})


def get_all_plans_for_role(role):
    plans = []
    role_pricing = SUBSCRIPTION_PRICING.get(role, {})
    for plan_type in role_pricing.keys():
        features = get_plan_features(role, plan_type)
        price = get_plan_price(role, plan_type)
        if features:
            plans.append({
                "type": plan_type,
                "price": price,
                "monthly_price": price,
                "yearly_price": get_plan_yearly_price(role, plan_type),
                **features
            })
    return plans


def check_feature_access(role, plan_type, feature_name):
    features = get_plan_features(role, plan_type)
    return features.get(feature_name, False)
