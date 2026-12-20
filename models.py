from typing import Optional, List, Dict, Any
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Date, Float, ForeignKey, Text, Enum, JSON, Index, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base
import enum


class UserRole(str, enum.Enum):
    USER = "user"
    BUSINESS = "business"
    ARTIST = "artist"
    ADMIN = "admin"
    SUPER_ADMIN = "super_admin"
    VENDOR = "vendor"
    ORGANIZER = "organizer"
class UserStatus(str, enum.Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    SUSPENDED = "suspended"


class EventStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"
    COMPLETED = "completed"


class TicketStatus(str, enum.Enum):
    AVAILABLE = "available"
    SOLD_OUT = "sold_out"
    LIMITED = "limited"
    CLOSED = "closed"
    ENDED = "ended"


class PaymentStatus(str, enum.Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    REFUNDED = "refunded"


class PaymentMethod(str, enum.Enum):
    STRIPE = "stripe"
    YOOPAY = "yoopay"
    WECHAT_PAY = "wechat_pay"
    ALIPAY = "alipay"
    PAYPAL = "paypal"


class PromoterTier(str, enum.Enum):
    BASIC = "basic"
    SILVER = "silver"
    GOLD = "gold"
    PLATINUM = "platinum"


class EventPromoterStatus(str, enum.Enum):
    PENDING = "pending"
    ACTIVE = "active"
    PAUSED = "paused"
    REMOVED = "removed"


class VendorOrderStatus(str, enum.Enum):
    PENDING_VERIFICATION = "pending_verification"
    ACCEPTED = "accepted"
    PREPARING = "preparing"
    READY = "ready"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class VendorPaymentMethod(str, enum.Enum):
    WECHAT_ONLY = "wechat_only"
    ALIPAY_ONLY = "alipay_only"
    BOTH = "both"


class City(str, enum.Enum):
    BEIJING = "beijing"
    SHANGHAI = "shanghai"
    GUANGZHOU = "guangzhou"
    SHENZHEN = "shenzhen"
    CHENGDU = "chengdu"
    HANGZHOU = "hangzhou"
    NINGBO = "ningbo"
    YIWU = "yiwu"
    NANJING = "nanjing"
    WUHAN = "wuhan"
    XIAN = "xian"
    CHONGQING = "chongqing"
    SUZHOU = "suzhou"
    TIANJIN = "tianjin"
    QINGDAO = "qingdao"
    DALIAN = "dalian"
    XIAMEN = "xiamen"
    KUNMING = "kunming"
    CHANGSHA = "changsha"
    ZHENGZHOU = "zhengzhou"
    HARBIN = "harbin"
    CHANGCHUN = "changchun"
    SHENYANG = "shenyang"
    SHIJIAZHUANG = "shijiazhuang"
    TAIYUAN = "taiyuan"
    JINAN = "jinan"
    HEFEI = "hefei"
    NANCHANG = "nanchang"
    FUZHOU = "fuzhou"
    NANNING = "nanning"
    GUIYANG = "guiyang"
    LANZHOU = "lanzhou"
    HAIKOU = "haikou"
    HOHHOT = "hohhot"
    URUMQI = "urumqi"
    LHASA = "lhasa"
    YINCHUAN = "yinchuan"
    XINING = "xining"
    WUXI = "wuxi"
    NANTONG = "nantong"
    CHANGZHOU = "changzhou"
    XUZHOU = "xuzhou"
    YANGZHOU = "yangzhou"
    SHAOXING = "shaoxing"
    JIAXING = "jiaxing"
    TAIZHOU = "taizhou"
    WENZHOU = "wenzhou"
    JINHUA = "jinhua"
    QUZHOU = "quzhou"
    ZHOUSHAN = "zhoushan"
    DONGGUAN = "dongguan"
    FOSHAN = "foshan"
    ZHUHAI = "zhuhai"
    ZHONGSHAN = "zhongshan"
    JIANGMEN = "jiangmen"
    HUIZHOU = "huizhou"
    SHANTOU = "shantou"
    ZHANJIANG = "zhanjiang"
    ZHAOQING = "zhaoqing"
    MAOMING = "maoming"
    MEIZHOU = "meizhou"
    QINGYUAN = "qingyuan"
    OTHER = "other"


class PayoutStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    PROCESSING = "processing"
    PAID = "paid"


class VerificationStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class VerificationType(str, enum.Enum):
    BUSINESS = "business"
    ARTIST = "artist"


class ArtistType(str, enum.Enum):
    ARTIST = "Artist"
    DJ = "DJ"
    MC = "MC"
    DANCER = "Dancer"
    PHOTOGRAPHER = "Photographer"
    SINGER = "Singer"


class BookingStatus(str, enum.Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    CONFIRMED = "confirmed"
    COMPLETED = "completed"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class RecapStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    PUBLISHED = "published"


class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=True)
    phone = Column(String(20), unique=True, index=True, nullable=True)
    password_hash = Column(String(255), nullable=True)
    
    # Social auth
    wechat_id = Column(String(255), unique=True, nullable=True)
    google_id = Column(String(255), unique=True, nullable=True)
    apple_id = Column(String(255), unique=True, nullable=True)
    
    # Profile
    first_name = Column(String(100), nullable=True)
    last_name = Column(String(100), nullable=True)
    username = Column(String(100), unique=True, index=True, nullable=True)
    avatar_url = Column(String(500), nullable=True)
    background_url = Column(String(500), nullable=True)
    bio = Column(Text, nullable=True)
    instagram = Column(String(255), nullable=True)
    twitter = Column(String(255), nullable=True)
    tiktok = Column(String(255), nullable=True)
    website = Column(String(255), nullable=True)
    
    # Role & Status
    role = Column(Enum(UserRole), default=UserRole.USER)
    status = Column(Enum(UserStatus), default=UserStatus.ACTIVE)
    is_verified = Column(Boolean, default=False)
    verification_badge = Column(Boolean, default=False)  # Premium badge assigned by super admin
    verification_badge_issued_at = Column(DateTime(timezone=True), nullable=True)
    verification_badge_issued_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Custom admin role for RBAC (nullable = legacy full admin access)
    admin_role_id = Column(Integer, ForeignKey("admin_roles.id"), nullable=True, index=True)
    
    # Preferences
    preferred_city = Column(Enum(City), nullable=True)
    preferred_language = Column(String(10), default="en")
    notifications_enabled = Column(Boolean, default=True)
    timezone = Column(String(50), default="Asia/Shanghai")
    is_private = Column(Boolean, default=False)
    
    # Push notification relationships
    push_subscriptions = relationship("PushSubscription", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan", order_by="Notification.created_at.desc()")
    notification_preferences = relationship("NotificationPreference", back_populates="user", uselist=False, cascade="all, delete-orphan")
    
    # Demographics (for analytics)
    gender = Column(String(20), nullable=True)  # male, female, other, prefer_not_to_say
    date_of_birth = Column(Date, nullable=True)
    
    # Foreigner mode
    foreigner_mode = Column(Boolean, default=False)
    
    # Password reset
    password_reset_token = Column(String(255), unique=True, nullable=True, index=True)
    password_reset_expires_at = Column(DateTime(timezone=True), nullable=True)

    # Refresh tokens (for persistent sessions) & server-side JWT revocation version
    refresh_token = Column(String(255), unique=True, nullable=True, index=True)
    refresh_token_expires_at = Column(DateTime(timezone=True), nullable=True)
    token_version = Column(Integer, default=0, nullable=False, server_default="0")
    last_login = Column(DateTime(timezone=True), nullable=True, index=True)

    # Two-factor authentication (TOTP)
    totp_secret = Column(String(64), nullable=True)
    totp_enabled = Column(Boolean, default=False)

    # Quick-login PIN
    pin_hash = Column(String(255), nullable=True)
    pin_enabled = Column(Boolean, default=False)

    # Extended profile & Points system
    profile_data = Column(JSON, nullable=True, default=dict)
    points_balance = Column(Integer, default=0, nullable=False)

    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    # Relationships
    admin_role = relationship("AdminRole", backref="users")
    artist_profile = relationship("ArtistProfile", back_populates="user", uselist=False)
    booking_requests_sent = relationship("BookingRequest", back_populates="requester", foreign_keys="BookingRequest.requester_id")
    business_profile = relationship("BusinessProfile", back_populates="user", uselist=False)
    community_comment_likes = relationship("CommunityCommentLike", back_populates="user")
    community_comments = relationship("CommunityComment", back_populates="user")
    community_likes = relationship("CommunityLike", back_populates="user")
    community_posts = relationship("CommunityPost", back_populates="user")
    followed_artists = relationship("ArtistFollow", back_populates="user")
    followed_events = relationship("EventFollow", back_populates="user")
    followed_organizers = relationship("OrganizerFollow", back_populates="user")
    followed_vendors = relationship("VendorFollow", back_populates="user")
    orders = relationship("Order", back_populates="user", foreign_keys="Order.user_id")
    organizer_profile = relationship("OrganizerProfile", back_populates="user", uselist=False)
    payout_requests = relationship("PayoutRequest", back_populates="user", foreign_keys="PayoutRequest.user_id")
    product_orders = relationship("ProductOrder", back_populates="user", foreign_keys="ProductOrder.user_id")
    subscriptions = relationship("Subscription", back_populates="user", foreign_keys="Subscription.user_id")
    table_orders = relationship("TableOrder", back_populates="user", foreign_keys="TableOrder.user_id")
    ticket_orders = relationship("TicketOrder", back_populates="user", foreign_keys="TicketOrder.user_id")
    tickets = relationship("Ticket", back_populates="user", foreign_keys="Ticket.user_id")
    vendor_orders = relationship("VendorOrder", back_populates="user", foreign_keys="VendorOrder.user_id")
    vendor_profile = relationship("VendorProfile", back_populates="user", uselist=False)
    verification_requests = relationship("VerificationRequest", back_populates="user", foreign_keys="VerificationRequest.user_id")
    conversations = relationship("Conversation", primaryjoin="or_(User.id==Conversation.participant_1_id, User.id==Conversation.participant_2_id)")
    sent_messages = relationship("Message", primaryjoin="User.id==Message.sender_id")
    
    # SIA - Sound It Assistant
    assistant_sessions = relationship("AssistantSession", back_populates="user", cascade="all, delete-orphan")
    assistant_drafts = relationship("AssistantDraft", back_populates="user", cascade="all, delete-orphan")
    assistant_unanswered = relationship("AssistantUnansweredQuestion", back_populates="user", cascade="all, delete-orphan")


class PageVisit(Base):
    """Page visit tracking for analytics"""
    __tablename__ = "page_visits"
    
    id = Column(Integer, primary_key=True, index=True)
    ip_address = Column(String(45), nullable=True)
    user_agent = Column(String(500), nullable=True)
    path = Column(String(500), nullable=True)
    method = Column(String(10), nullable=True)
    referrer = Column(String(500), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    session_id = Column(String(100), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Geolocation
    country = Column(String(100), nullable=True, index=True)
    country_code = Column(String(5), nullable=True)
    city = Column(String(100), nullable=True, index=True)
    region = Column(String(100), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # User demographics (from user profile when logged in)
    gender = Column(String(20), nullable=True, index=True)
    age = Column(Integer, nullable=True, index=True)
    
    # Device / browser
    browser = Column(String(50), nullable=True, index=True)
    browser_version = Column(String(50), nullable=True)
    os = Column(String(50), nullable=True, index=True)
    os_version = Column(String(50), nullable=True)
    device_type = Column(String(20), nullable=True, index=True)  # desktop, mobile, tablet
    
    user = relationship("User", backref="page_visits")


class AnalyticsEvent(Base):
    """General event tracking for comprehensive analytics."""
    __tablename__ = "analytics_events"
    
    id = Column(Integer, primary_key=True, index=True)
    event_type = Column(String(50), nullable=False, index=True)
    event_category = Column(String(50), nullable=True, index=True)
    
    # User context
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    session_id = Column(String(100), nullable=True, index=True)
    
    # Event data (flexible JSON)
    event_data = Column(JSON, nullable=True)
    
    # Page context
    path = Column(String(500), nullable=True, index=True)
    referrer = Column(String(500), nullable=True)
    
    # Device / geo (denormalized for fast queries)
    ip_address = Column(String(45), nullable=True)
    country = Column(String(100), nullable=True, index=True)
    country_code = Column(String(5), nullable=True)
    city = Column(String(100), nullable=True, index=True)
    device_type = Column(String(20), nullable=True, index=True)
    browser = Column(String(50), nullable=True, index=True)
    os = Column(String(50), nullable=True, index=True)
    
    # Platform domain
    domain = Column(String(50), nullable=True, index=True)  # sounditent.com or sounditent.cn
    
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    
    user = relationship("User", backref="analytics_events")


class AnalyticsSession(Base):
    """Session tracking for engagement and retention analytics."""
    __tablename__ = "analytics_sessions"
    
    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String(100), nullable=False, unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    
    # Session metrics
    started_at = Column(DateTime(timezone=True), server_default=func.now())
    ended_at = Column(DateTime(timezone=True), nullable=True)
    duration_seconds = Column(Integer, nullable=True)
    
    # Engagement
    page_views = Column(Integer, default=0)
    events_count = Column(Integer, default=0)
    
    # Entry / exit
    entry_path = Column(String(500), nullable=True)
    exit_path = Column(String(500), nullable=True)
    
    # Device / geo
    ip_address = Column(String(45), nullable=True)
    country = Column(String(100), nullable=True, index=True)
    country_code = Column(String(5), nullable=True)
    city = Column(String(100), nullable=True, index=True)
    device_type = Column(String(20), nullable=True, index=True)
    browser = Column(String(50), nullable=True, index=True)
    os = Column(String(50), nullable=True, index=True)
    
    # Platform
    domain = Column(String(50), nullable=True, index=True)
    
    user = relationship("User", backref="analytics_sessions")


class StaffMember(Base):
    """Business staff members (sub-accounts for events)"""
    __tablename__ = "staff_members"
    
    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    
    full_name = Column(String(200), nullable=False)
    login = Column(String(100), nullable=False, unique=True)
    email = Column(String(255), nullable=False)
    phone = Column(String(20), nullable=True)
    role = Column(String(50), nullable=False, default="Scanner")
    status = Column(String(20), nullable=False, default="Pending")
    
    password_hash = Column(String(255), nullable=True)
    token_version = Column(Integer, default=0, server_default="0", nullable=False)
    
    permissions = Column(JSON, nullable=True, default=dict)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    last_login = Column(DateTime(timezone=True), nullable=True)
    
    # Relationships
    business = relationship("User", foreign_keys=[business_id], backref="staff_members")
    user = relationship("User", foreign_keys=[user_id], backref="staff_invitations")


class ArtistProfile(Base):
    __tablename__ = "artist_profiles"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    slug = Column(String(120), nullable=True, index=True)
    
    # Artist Info
    stage_name = Column(String(100), nullable=False)
    artist_type = Column(String(20), nullable=True, default=ArtistType.ARTIST.value)
    genre = Column(String(100), nullable=True)
    genre_tags = Column(JSON, nullable=True)
    
    # Professional details
    bio = Column(Text, nullable=True)
    years_experience = Column(Integer, nullable=True)
    languages = Column(JSON, nullable=True)
    city = Column(Enum(City), nullable=True)
    
    # Music links
    spotify_url = Column(String(500), nullable=True)
    apple_music_url = Column(String(500), nullable=True)
    soundcloud_url = Column(String(500), nullable=True)
    youtube_url = Column(String(500), nullable=True)
    audiomack_url = Column(String(500), nullable=True)
    hearthis_url = Column(String(500), nullable=True)
    
    # Role-specific media
    dj_mix_url = Column(String(500), nullable=True)
    dj_mix_title = Column(String(200), nullable=True)
    dj_mix_duration = Column(Integer, nullable=True)
    
    dance_video_url = Column(String(500), nullable=True)
    dance_video_title = Column(String(200), nullable=True)
    dance_video_duration = Column(Integer, nullable=True)
    
    music_links = Column(JSON, nullable=True)
    
    # Booking settings
    starting_price = Column(Float, nullable=True)
    performance_duration = Column(String(50), nullable=True)
    event_types = Column(JSON, nullable=True)
    equipment_provided = Column(JSON, nullable=True)
    travel_availability = Column(String(50), nullable=True)
    travel_fee = Column(Float, nullable=True)
    
    # Stats
    followers_count = Column(Integer, default=0)
    events_count = Column(Integer, default=0)
    rating = Column(Float, default=0.0)
    reviews_count = Column(Integer, default=0)
    
    # Verification
    is_verified = Column(Boolean, default=False)
    is_approved = Column(Boolean, default=True)
    
    # Featured status
    is_featured = Column(Boolean, default=False)
    
    @property
    def city_id(self):
        return self.city.value if self.city else None
    
    # Performance history
    performance_history = Column(JSON, nullable=True)
    
    # Payment QR codes for bookings
    wechat_qr_url = Column(String(500), nullable=True)
    alipay_qr_url = Column(String(500), nullable=True)
    # Decoded QR content (payment URLs) for mobile deep-linking
    wechat_pay_url = Column(String(1000), nullable=True)
    alipay_pay_url = Column(String(1000), nullable=True)
    payment_instructions = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="artist_profile")

    events = relationship("EventArtist", back_populates="artist")
    followers = relationship("ArtistFollow", back_populates="artist")
    booking_requests = relationship("BookingRequest", back_populates="artist")
    availability = relationship("ArtistAvailability", back_populates="artist")
    reviews = relationship("ArtistReview", back_populates="artist")


class ArtistPortfolioMedia(Base):
    __tablename__ = "artist_portfolio_media"

    id = Column(Integer, primary_key=True, index=True)
    artist_id = Column(Integer, ForeignKey("artist_profiles.id"), nullable=False, index=True)
    media_type = Column(String(50), nullable=False)  # audio, video, image
    title = Column(String(200), nullable=True)
    url = Column(String(500), nullable=False)
    duration_seconds = Column(Integer, nullable=True)
    position = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    artist = relationship("ArtistProfile", backref="portfolio_media_items")


class OrganizerProfile(Base):
    __tablename__ = "organizer_profiles"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    slug = Column(String(220), nullable=True, index=True)
    
    # Organization Info
    organization_name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    website = Column(String(500), nullable=True)
    address = Column(String(500), nullable=True)
    city = Column(Enum(City), nullable=True)
    
    # Verification
    is_verified = Column(Boolean, default=False)
    is_approved = Column(Boolean, default=False)
    is_business = Column(Boolean, default=False)
    verification_documents = Column(JSON, nullable=True)
    
    # Featured status
    is_featured = Column(Boolean, default=False)
    
    # Stats
    events_count = Column(Integer, default=0)
    total_revenue = Column(Float, default=0.0)
    rating = Column(Float, default=0.0)
    reviews_count = Column(Integer, default=0)
    
    # Link to unified BusinessProfile
    business_profile_id = Column(Integer, ForeignKey("business_profiles.id"), nullable=True)
    
    # Media
    gallery_images = Column(JSON, nullable=True)
    photo_album_url = Column(String(1000), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="organizer_profile")
    events = relationship("Event", back_populates="organizer")
    business_profile = relationship("BusinessProfile", back_populates="organizer_profiles")
    followers = relationship("OrganizerFollow", back_populates="organizer")
    reviews = relationship("OrganizerReview", back_populates="organizer")


class BusinessProfile(Base):
    __tablename__ = "business_profiles"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    slug = Column(String(220), nullable=True, index=True)
    
    # Business Info
    business_name = Column(String(200), nullable=False)
    business_type = Column(JSON, nullable=True)
    description = Column(Text, nullable=True)
    website = Column(String(500), nullable=True)
    address = Column(String(500), nullable=True)
    
    # Verification
    is_verified = Column(Boolean, default=False)
    is_approved = Column(Boolean, default=False)
    verification_documents = Column(JSON, nullable=True)
    
    # Stats
    total_revenue = Column(Float, default=0.0)
    events_count = Column(Integer, default=0)
    rating = Column(Float, default=0.0)
    reviews_count = Column(Integer, default=0)
    
    # Location
    city = Column(Enum(City), nullable=True)
    
    # Media
    gallery_images = Column(JSON, nullable=True)
    photo_album_url = Column(String(1000), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="business_profile")
    organizer_profiles = relationship("OrganizerProfile", back_populates="business_profile")
    clubs = relationship("Club", back_populates="business_claimed_by")
    food_spots = relationship("FoodSpot", back_populates="business_claimed_by")
    reviews = relationship("BusinessReview", back_populates="business")


class Club(Base):
    __tablename__ = "clubs"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Basic Info
    name = Column(String(200), nullable=False)
    name_cn = Column(String(200), nullable=True)
    
    # Location
    city = Column(Enum(City), nullable=False)
    address = Column(String(500), nullable=False)
    district = Column(String(100), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # Description
    description = Column(Text, nullable=True)
    
    # Music & Vibe
    music_genres = Column(JSON, nullable=True)
    is_afrobeat_friendly = Column(Boolean, default=False)
    category = Column(String(50), nullable=True)
    
    # Images
    cover_image = Column(String(500), nullable=True)
    gallery_images = Column(JSON, nullable=True)
    
    # Contact
    phone = Column(String(20), nullable=True)
    wechat_id = Column(String(100), nullable=True)
    
    # Status
    is_verified = Column(Boolean, default=False)
    
    # Business claim
    business_claimed_by_id = Column(Integer, ForeignKey("business_profiles.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    business_claimed_by = relationship("BusinessProfile", back_populates="clubs")


class FoodSpot(Base):
    __tablename__ = "food_spots"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Basic Info
    name = Column(String(200), nullable=False)
    name_cn = Column(String(200), nullable=True)
    
    # Location
    city = Column(Enum(City), nullable=False)
    address = Column(String(500), nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # Description
    description = Column(Text, nullable=True)
    
    # Food details
    cuisine_type = Column(String(100), nullable=True)
    price_range = Column(String(10), nullable=True)
    
    # Images
    cover_image = Column(String(500), nullable=True)
    
    # Status
    is_verified = Column(Boolean, default=False)
    
    # Business claim
    business_claimed_by_id = Column(Integer, ForeignKey("business_profiles.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    business_claimed_by = relationship("BusinessProfile", back_populates="food_spots")


class VendorProfile(Base):
    __tablename__ = "vendor_profiles"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    slug = Column(String(220), nullable=True, index=True)
    
    business_name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    vendor_type = Column(String(50), nullable=True)
    categories = Column(JSON, nullable=True)

    # Optional business ownership — a business account (e.g. trading company) can own/run this vendor
    business_profile_id = Column(Integer, ForeignKey("business_profiles.id"), nullable=True, index=True)
    
    logo_url = Column(String(500), nullable=True)
    banner_url = Column(String(500), nullable=True)
    
    # Contact & Location
    city = Column(Enum(City), nullable=True)
    address = Column(String(500), nullable=True)
    phone = Column(String(50), nullable=True)
    email = Column(String(200), nullable=True)
    website = Column(String(500), nullable=True)
    instagram = Column(String(200), nullable=True)
    wechat = Column(String(200), nullable=True)
    
    # Stats
    rating = Column(Float, default=0.0)
    reviews_count = Column(Integer, default=0)
    followers_count = Column(Integer, default=0)
    
    # Verification
    is_verified = Column(Boolean, default=False)
    is_approved = Column(Boolean, default=False)
    
    # Featured status
    is_featured = Column(Boolean, default=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="vendor_profile")
    business_profile = relationship("BusinessProfile", foreign_keys=[business_profile_id])
    products = relationship("Product", back_populates="vendor")
    events = relationship("EventVendor", back_populates="vendor")
    followers = relationship("VendorFollow", back_populates="vendor")
    reviews = relationship("VendorReview", back_populates="vendor")
    payment_settings = relationship("VendorPaymentSettings", back_populates="vendor", uselist=False)
    vendor_orders = relationship("VendorOrder", back_populates="vendor")
    
    @property
    def city_id(self):
        return self.city.value if self.city else None


class Product(Base):
    __tablename__ = "products"
    
    id = Column(Integer, primary_key=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id"), index=True)
    
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    price = Column(Float, nullable=False)
    currency = Column(String(3), default="CNY")
    image_url = Column(String(500), nullable=True)
    images = Column(JSON, default=list)  # Array of image URLs
    category = Column(String(100), nullable=True)
    product_type = Column(String(50), nullable=True)
    variations = Column(JSON, nullable=True)
    stock_quantity = Column(Integer, default=0)

    # Preorder configuration
    is_preorder_enabled = Column(Boolean, default=False)
    preorder_open_date = Column(String(100), nullable=True)
    preorder_close_date = Column(String(100), nullable=True)
    preorder_fulfilment_date = Column(String(100), nullable=True)
    preorder_quantity = Column(Integer, nullable=True)
    
    # Payment QR codes for manual checkout
    wechat_qr_url = Column(String(500), nullable=True)
    alipay_qr_url = Column(String(500), nullable=True)
    # Decoded QR content (payment URLs) for mobile deep-linking
    wechat_pay_url = Column(String(1000), nullable=True)
    alipay_pay_url = Column(String(1000), nullable=True)
    payment_instructions = Column(Text, nullable=True)
    
    status = Column(String(20), default="active")
    is_featured = Column(Boolean, default=False)
    sort_order = Column(Integer, default=0)
    
    # Event-specific product (nullable = general catalog)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True, index=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    # Relationships
    vendor = relationship("VendorProfile", back_populates="products")
    product_orders = relationship("ProductOrder", back_populates="product")
    event = relationship("Event", back_populates="vendor_products")


class VendorPaymentSettings(Base):
    __tablename__ = "vendor_payment_settings"
    
    id = Column(Integer, primary_key=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id"), unique=True, nullable=False)
    
    # WeChat Pay
    wechat_qr_url = Column(String(500), nullable=True)
    wechat_display_name = Column(String(100), nullable=True)
    
    # Alipay
    alipay_qr_url = Column(String(500), nullable=True)
    alipay_display_name = Column(String(100), nullable=True)

    # Decoded QR content (payment URLs) for mobile deep-linking
    wechat_pay_url = Column(String(1000), nullable=True)
    alipay_pay_url = Column(String(1000), nullable=True)
    
    # Preferred method
    preferred_method = Column(Enum(VendorPaymentMethod), default=VendorPaymentMethod.BOTH)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    vendor = relationship("VendorProfile", back_populates="payment_settings")


class VendorOrder(Base):
    __tablename__ = "vendor_orders"
    
    id = Column(Integer, primary_key=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    
    # Customer info
    customer_name = Column(String(100), nullable=False)
    customer_phone = Column(String(20), nullable=True)
    delivery_location = Column(Text, nullable=True)
    customer_notes = Column(Text, nullable=True)
    
    # Payment
    payment_method = Column(String(20), nullable=False)  # wechat_pay, alipay
    payment_screenshot = Column(String(500), nullable=False)
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payment_reference = Column(String(100), nullable=True)
    total_amount = Column(Float, nullable=False)
    currency = Column(String(3), default="CNY")
    
    # Order status
    status = Column(Enum(VendorOrderStatus), default=VendorOrderStatus.PENDING_VERIFICATION, index=True)
    is_preorder = Column(Boolean, default=False)
    fulfilment_date = Column(String(100), nullable=True)
    
    # QR Code for approved order
    order_code = Column(String(255), unique=True, nullable=True, index=True)
    order_qr_code = Column(String(1500), nullable=True)
    
    # Vendor approval
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    
    # Usage tracking
    used_at = Column(DateTime(timezone=True), nullable=True)
    used_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    vendor = relationship("VendorProfile", back_populates="vendor_orders")
    user = relationship("User", foreign_keys=[user_id], back_populates="vendor_orders")
    event = relationship("Event", back_populates="vendor_orders")
    items = relationship("VendorOrderItem", back_populates="vendor_order", cascade="all, delete-orphan")
    reviewer = relationship("User", foreign_keys=[reviewed_by])


class VendorOrderItem(Base):
    __tablename__ = "vendor_order_items"
    
    id = Column(Integer, primary_key=True, index=True)
    vendor_order_id = Column(Integer, ForeignKey("vendor_orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    
    product_name = Column(String(200), nullable=False)
    product_price = Column(Float, nullable=False)
    quantity = Column(Integer, default=1)
    subtotal = Column(Float, nullable=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    vendor_order = relationship("VendorOrder", back_populates="items")
    product = relationship("Product")


class EventVendor(Base):
    __tablename__ = "event_vendors"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"))
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id"))
    
    booth_location = Column(String(100), nullable=True)
    status = Column(String(20), default="pending")
    fee_paid = Column(Boolean, default=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    event = relationship("Event", back_populates="vendors")
    vendor = relationship("VendorProfile", back_populates="events")


class BookingRequest(Base):
    __tablename__ = "booking_requests"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # References
    artist_id = Column(Integer, ForeignKey("artist_profiles.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    requester_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    
    # Status
    status = Column(Enum(BookingStatus), default=BookingStatus.PENDING)
    
    # Event Details
    event_name = Column(String(200), nullable=True)
    event_type = Column(String(100), nullable=True)
    event_date = Column(DateTime(timezone=True), nullable=True)
    event_time = Column(String(50), nullable=True)
    event_city = Column(String(100), nullable=True)
    event_location = Column(String(255), nullable=True)
    
    # Creative role (derived from artist.artist_type at creation)
    creative_role = Column(String(50), nullable=True)
    
    # Booking Details
    budget = Column(Float, nullable=True)
    duration_hours = Column(Integer, nullable=True)
    message = Column(Text, nullable=True)
    
    # Contact Info
    contact_name = Column(String(100), nullable=True)
    contact_phone = Column(String(20), nullable=True)
    contact_email = Column(String(255), nullable=True)
    
    # Additional requirements
    equipment_needed = Column(JSON, nullable=True)
    travel_required = Column(Boolean, default=False)
    special_requests = Column(Text, nullable=True)
    
    # Pricing
    agreed_price = Column(Float, nullable=True)
    payment_method = Column(String(50), nullable=True)
    
    # Payment proof
    payment_screenshot = Column(String(500), nullable=True)
    payment_amount = Column(Float, nullable=True)
    deposit_amount = Column(Float, nullable=True)
    payment_currency = Column(String(3), default="CNY", nullable=True)
    payer_name = Column(String(100), nullable=True)
    payer_notes = Column(Text, nullable=True)
    payment_status = Column(String(20), default="pending", nullable=True)
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payment_reference = Column(String(100), nullable=True)
    payment_submitted_at = Column(DateTime(timezone=True), nullable=True)
    payment_reviewed_at = Column(DateTime(timezone=True), nullable=True)
    payment_verified_at = Column(DateTime(timezone=True), nullable=True)
    
    # Review / moderation
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    artist = relationship("ArtistProfile", back_populates="booking_requests")
    event = relationship("Event")
    requester = relationship("User", back_populates="booking_requests_sent", foreign_keys=[requester_id])
    messages = relationship("BookingMessage", back_populates="booking")
    reviews = relationship("ArtistReview", back_populates="booking")


class BookingMessage(Base):
    __tablename__ = "booking_messages"
    
    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("booking_requests.id"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    booking = relationship("BookingRequest", back_populates="messages")
    sender = relationship("User", overlaps="conversations,sent_messages")


class ArtistReview(Base):
    __tablename__ = "artist_reviews"
    
    id = Column(Integer, primary_key=True, index=True)
    artist_id = Column(Integer, ForeignKey("artist_profiles.id"), nullable=False)
    booking_id = Column(Integer, ForeignKey("booking_requests.id"), nullable=False)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Review content
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    event_type = Column(String(100), nullable=True)
    is_verified = Column(Boolean, default=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    artist = relationship("ArtistProfile", back_populates="reviews")
    booking = relationship("BookingRequest", back_populates="reviews")
    reviewer = relationship("User")


class VendorReview(Base):
    __tablename__ = "vendor_reviews"
    
    id = Column(Integer, primary_key=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id"), nullable=False)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    is_verified = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    vendor = relationship("VendorProfile", back_populates="reviews")
    reviewer = relationship("User")


class BusinessReview(Base):
    __tablename__ = "business_reviews"
    
    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("business_profiles.id"), nullable=False)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    is_verified = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    business = relationship("BusinessProfile", back_populates="reviews")
    reviewer = relationship("User")


class OrganizerReview(Base):
    __tablename__ = "organizer_reviews"
    
    id = Column(Integer, primary_key=True, index=True)
    organizer_id = Column(Integer, ForeignKey("organizer_profiles.id"), nullable=False)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    is_verified = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    organizer = relationship("OrganizerProfile", back_populates="reviews")
    reviewer = relationship("User")


class EventReview(Base):
    """Reviews for events — one review per user per event (upsert on re-submit)."""
    __tablename__ = "event_reviews"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False, index=True)
    
    rating = Column(Integer, nullable=False)  # 1-5
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    __table_args__ = (
        UniqueConstraint("user_id", "event_id", name="uq_event_reviews_user_event"),
    )
    
    user = relationship("User", backref="event_reviews")
    event = relationship("Event", backref="event_reviews")


class Conversation(Base):
    __tablename__ = "conversations"
    
    id = Column(Integer, primary_key=True, index=True)
    participant_1_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    participant_2_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    participant_1 = relationship("User", foreign_keys=[participant_1_id], overlaps="conversations")
    participant_2 = relationship("User", foreign_keys=[participant_2_id], overlaps="conversations")
    messages = relationship("Message", back_populates="conversation", order_by="Message.created_at", overlaps="sender")


class Message(Base):
    __tablename__ = "messages"
    
    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    content = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    conversation = relationship("Conversation", back_populates="messages")
    sender = relationship("User", overlaps="sent_messages")


class ArtistAvailability(Base):
    __tablename__ = "artist_availability"
    
    id = Column(Integer, primary_key=True, index=True)
    artist_id = Column(Integer, ForeignKey("artist_profiles.id"), nullable=False)
    
    # Date
    date = Column(DateTime(timezone=True), nullable=False)
    
    # Status
    status = Column(String(20), default="available")
    
    # Optional note
    note = Column(String(255), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    artist = relationship("ArtistProfile", back_populates="availability")


class PayoutRequest(Base):
    __tablename__ = "payout_requests"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # User requesting payout & Associated business
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    business_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    
    # Amount & Currency
    amount = Column(Float, nullable=False)
    currency = Column(String(3), default="CNY")
    
    # Status
    status = Column(Enum(PayoutStatus), default=PayoutStatus.PENDING, index=True)
    
    # Payment method, details & references
    payment_method = Column(String(50), nullable=True)
    payment_details = Column(JSON, nullable=True)
    transaction_reference = Column(String(100), nullable=True)
    idempotency_key = Column(String(100), nullable=True, unique=True, index=True)

    # Review & Rejection
    rejection_reason = Column(Text, nullable=True)
    admin_notes = Column(Text, nullable=True)
    
    # Timestamps
    requested_at = Column(DateTime(timezone=True), server_default=func.now())
    processed_at = Column(DateTime(timezone=True), nullable=True)
    
    # Processed by
    processed_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Relationships
    user = relationship("User", back_populates="payout_requests", foreign_keys=[user_id])
    business = relationship("User", foreign_keys=[business_id])
    processed_by = relationship("User", foreign_keys=[processed_by_id])

    @property
    def created_at(self):
        """Backwards compatibility alias for requested_at"""
        return self.requested_at


class VerificationRequest(Base):
    __tablename__ = "verification_requests"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # User requesting verification
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Request type
    request_type = Column(Enum(VerificationType), nullable=False)
    
    # Status
    status = Column(Enum(VerificationStatus), default=VerificationStatus.PENDING)
    
    # Documents
    documents = Column(JSON, nullable=True)
    
    # Timestamps
    submitted_at = Column(DateTime(timezone=True), server_default=func.now())
    processed_at = Column(DateTime(timezone=True), nullable=True)
    
    # Processed by
    processed_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Admin notes
    notes = Column(Text, nullable=True)
    
    # Relationships
    user = relationship("User", back_populates="verification_requests", foreign_keys=[user_id])
    processed_by = relationship("User", foreign_keys=[processed_by_id])


class Venue(Base):
    __tablename__ = "venues"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    name_cn = Column(String(200), nullable=True)
    
    # Location
    address = Column(String(500), nullable=False)
    city = Column(Enum(City), nullable=False)
    district = Column(String(100), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # Details
    description = Column(Text, nullable=True)
    description_cn = Column(Text, nullable=True)
    capacity = Column(Integer, nullable=True)
    
    # Foreigner friendly
    english_friendly = Column(Boolean, default=False)
    english_menu = Column(Boolean, default=False)
    accepts_foreign_cards = Column(Boolean, default=False)
    
    # Contact
    phone = Column(String(20), nullable=True)
    wechat_id = Column(String(100), nullable=True)
    dianping_url = Column(String(500), nullable=True)
    
    # Images
    images = Column(JSON, nullable=True)
    cover_image = Column(String(500), nullable=True)
    
    # Category
    category = Column(String(50), nullable=True)
    cuisine_type = Column(String(100), nullable=True)
    price_range = Column(String(10), nullable=True)
    
    # Hours
    opening_hours = Column(JSON, nullable=True)
    
    # Status
    is_active = Column(Boolean, default=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    events = relationship("Event", back_populates="venue")


class Event(Base):
    __tablename__ = "events"
    
    id = Column(Integer, primary_key=True, index=True)
    organizer_id = Column(Integer, ForeignKey("organizer_profiles.id"), index=True)
    venue_id = Column(Integer, ForeignKey("venues.id"), nullable=True, index=True)
    slug = Column(String(220), nullable=True, index=True)
    
    # Event Info
    title = Column(String(200), nullable=False)
    title_cn = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)
    description_cn = Column(Text, nullable=True)
    
    # Date & Time
    start_date = Column(DateTime(timezone=True), nullable=False, index=True)
    end_date = Column(DateTime(timezone=True), nullable=True, index=True)
    
    # Location
    city = Column(Enum(City), nullable=False, index=True)
    address = Column(String(500), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # Media
    flyer_image = Column(String(500), nullable=True)
    gallery_images = Column(JSON, nullable=True)
    photo_album_url = Column(String(1000), nullable=True)
    
    # Capacity & Status
    capacity = Column(Integer, nullable=True)
    status = Column(Enum(EventStatus), default=EventStatus.DRAFT, index=True)
    
    # Display & Ticket Control options
    show_remaining_tickets = Column(Boolean, default=True)
    ticket_sales_closed = Column(Boolean, default=False, index=True)    
    # Stats
    views_count = Column(Integer, default=0, index=True)
    tickets_sold = Column(Integer, default=0, index=True)
    
    # Featured status
    is_featured = Column(Boolean, default=False, index=True)
    
    # Social sharing
    share_url = Column(String(500), nullable=True)
    qr_code = Column(Text, nullable=True)
    
    # Tags / genres
    tags = Column(JSON, nullable=True)
    
    # Event details
    event_type = Column(String(100), nullable=True)
    refund_policy = Column(String(50), nullable=True)
    # Organizer-controlled: when False, buyers cannot cancel/refund their orders
    refunds_allowed = Column(Boolean, default=False)
    # Percentage (0-100) of ONE ticket price allocated to the table, once per table booking
    table_allocation_percent = Column(Float, nullable=True)
    # Whether the event displays the organizer's reusable default/master drink menu
    use_default_drinks = Column(Boolean, default=True, server_default="true")
    require_id = Column(Boolean, default=False)
    
    # Payment QR codes for manual ticketing
    wechat_qr_url = Column(String(500), nullable=True)
    alipay_qr_url = Column(String(500), nullable=True)
    # Decoded QR content (payment URLs) for mobile deep-linking - filled by utils/qr_decoder
    wechat_pay_url = Column(String(1000), nullable=True)
    alipay_pay_url = Column(String(1000), nullable=True)
    ticket_price = Column(Float, nullable=True)
    payment_instructions = Column(Text, nullable=True)
    
    # Promoter & Referral settings
    promoter_enabled = Column(Boolean, default=False)
    default_commission_rate = Column(Float, default=10.0)  # percentage
    default_discount_percent = Column(Float, default=5.0)  # percentage
    max_discount_amount = Column(Float, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    organizer = relationship("OrganizerProfile", back_populates="events")
    venue = relationship("Venue", back_populates="events")
    ticket_tiers = relationship("TicketTier", back_populates="event")
    artists = relationship("EventArtist", back_populates="event")
    vendors = relationship("EventVendor", back_populates="event")
    followers = relationship("EventFollow", back_populates="event")
    tickets = relationship("Ticket", back_populates="event")
    community_posts = relationship("CommunityPost", back_populates="event")
    
    # Vendor marketplace relationships
    vendor_products = relationship("Product", back_populates="event")
    vendor_orders = relationship("VendorOrder", back_populates="event")
    
    # Ticketing system relationships
    ticket_orders = relationship("TicketOrder", back_populates="event")
    payment_qr = relationship("EventPaymentQR", back_populates="event", uselist=False)
    
    # Table reservation relationships
    table_packages = relationship("TablePackage", back_populates="event")
    table_orders = relationship("TableOrder", back_populates="event")
    
    # Promoter relationships
    event_promoters = relationship("EventPromoter", back_populates="event")
    promoter_referrals = relationship("PromoterReferral", back_populates="event")

    # Backward-compatible convenience properties
    @property
    def venue_name(self) -> Optional[str]:
        if self.venue and getattr(self.venue, "name", None):
            return self.venue.name
        return self.address or ""

    @property
    def flyer_url(self) -> Optional[str]:
        return self.flyer_image

    @property
    def images(self) -> list:
        if self.gallery_images and isinstance(self.gallery_images, list):
            return self.gallery_images
        return [self.flyer_image] if self.flyer_image else []

    @property
    def is_free(self) -> bool:
        return not self.ticket_price or self.ticket_price <= 0
    
    # Composite indexes for common event queries
    __table_args__ = (
        Index('ix_events_status_start_end', status, start_date, end_date),
        Index('ix_events_city_status_start', city, status, start_date),
    )


class EventArtist(Base):
    __tablename__ = "event_artists"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"))
    artist_id = Column(Integer, ForeignKey("artist_profiles.id"))
    performance_time = Column(DateTime(timezone=True), nullable=True)
    
    # Relationships
    event = relationship("Event", back_populates="artists")
    artist = relationship("ArtistProfile", back_populates="events")


class TicketTier(Base):
    __tablename__ = "ticket_tiers"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"))
    
    name = Column(String(100), nullable=False)
    name_cn = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)
    
    price = Column(Float, nullable=False)
    currency = Column(String(3), default="CNY")
    
    quantity = Column(Integer, nullable=False)
    quantity_sold = Column(Integer, default=0)
    
    # Limits
    max_per_order = Column(Integer, default=10)
    
    # Status
    status = Column(Enum(TicketStatus), default=TicketStatus.AVAILABLE)
    
    # Sale period
    sale_start = Column(DateTime(timezone=True), nullable=True)
    sale_end = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    event = relationship("Event", back_populates="ticket_tiers")
    tickets = relationship("Ticket", back_populates="ticket_tier")


class Ticket(Base):
    __tablename__ = "tickets"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    ticket_tier_id = Column(Integer, ForeignKey("ticket_tiers.id"), index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=True, index=True)
    ticket_order_id = Column(Integer, ForeignKey("ticket_orders.id"), nullable=True)
    table_order_id = Column(Integer, ForeignKey("table_orders.id"), nullable=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True, index=True)
    
    # Ticket Info
    ticket_number = Column(String(50), unique=True, nullable=False)
    qr_token = Column(String(255), unique=True, index=True, nullable=False)
    qr_code = Column(Text, nullable=True)
    
    # Status
    status = Column(String(50), default="active", index=True)
    
    # Verification
    is_used = Column(Boolean, default=False)
    used_at = Column(DateTime(timezone=True), nullable=True, index=True)
    
    # Audit trail
    verified_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    verification_notes = Column(Text, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", foreign_keys=[user_id], back_populates="tickets")
    ticket_tier = relationship("TicketTier", back_populates="tickets")
    order = relationship("Order", back_populates="tickets")
    ticket_order = relationship("TicketOrder", back_populates="tickets")
    event = relationship("Event", back_populates="tickets")
    verified_by_user = relationship("User", foreign_keys=[verified_by_user_id])


class Order(Base):
    __tablename__ = "orders"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    
    # Order Info
    order_number = Column(String(50), unique=True, nullable=False)
    total_amount = Column(Float, nullable=False)
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payment_reference = Column(String(100), nullable=True)
    currency = Column(String(3), default="CNY")
    
    # Payment
    payment_method = Column(Enum(PaymentMethod), nullable=True)
    payment_status = Column(Enum(PaymentStatus), default=PaymentStatus.PENDING)
    payment_id = Column(String(255), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    
    # Manual QR Payment Fields (Beta Launch)
    qr_code_url = Column(String(500), nullable=True)  # QR code image URL for manual payment
    qr_expires_at = Column(DateTime(timezone=True), nullable=True)  # 24 hour expiry
    payment_screenshot_url = Column(String(500), nullable=True)  # Uploaded payment proof
    screenshot_uploaded_at = Column(DateTime(timezone=True), nullable=True)
    verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)  # Admin who verified
    verified_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)  # If payment rejected
    
    # Refund
    refund_amount = Column(Float, nullable=True)
    refunded_at = Column(DateTime(timezone=True), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="orders", foreign_keys=[user_id])
    tickets = relationship("Ticket", back_populates="order")
    items = relationship("OrderItem", back_populates="order")
    
    # Table args for unique constraint on payment_proof_hash (when not null)
    __table_args__ = (
        {'sqlite_autoincrement': True},
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    
    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"))
    ticket_tier_id = Column(Integer, ForeignKey("ticket_tiers.id"), nullable=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=True)
    quantity = Column(Integer, nullable=False)
    price = Column(Float, nullable=False)
    
    # Relationships
    order = relationship("Order", back_populates="items")
    ticket_tier = relationship("TicketTier")
    product = relationship("Product")


class PaymentVerification(Base):
    """Stores payment screenshot uploads for manual/auto verification"""
    __tablename__ = "payment_verifications"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    order_ref = Column(String(50), nullable=False, index=True)
    
    # Screenshot image
    screenshot_url = Column(String(500), nullable=True)
    
    # Detected information
    detected_amount = Column(Float, nullable=True)
    detected_date = Column(String(50), nullable=True)
    detected_time = Column(String(50), nullable=True)
    detected_payee = Column(String(200), nullable=True)
    
    # Verification status
    status = Column(String(20), default="pending")
    verified_at = Column(DateTime(timezone=True), nullable=True)
    verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Rejection reason
    rejection_reason = Column(Text, nullable=True)
    
    # Expected payment amount
    expected_amount = Column(Float, nullable=False)
    
    # External payment reference
    payment_id = Column(String(255), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class YooPayPayment(Base):
    """Stores YooPay URL-based payment attempts and verifications"""
    __tablename__ = "yoopay_payments"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Internal Payment ID (e.g., PAY-20250223-7842)
    payment_id = Column(String(50), unique=True, nullable=False, index=True)
    
    # Order reference
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # YooPay URL provided by user after payment
    yoopay_url = Column(String(500), nullable=True)
    
    # Extracted transaction ID from YooPay URL
    yoopay_transaction_id = Column(String(100), nullable=True, index=True)
    
    # Payment status
    status = Column(String(20), default="pending")  # pending, validating, completed, failed, reused
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    validated_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    
    # Validation notes
    validation_message = Column(Text, nullable=True)
    
    # Relationships
    order = relationship("Order")


class ArtistFollow(Base):
    __tablename__ = "artist_follows"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    artist_id = Column(Integer, ForeignKey("artist_profiles.id"))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="followed_artists")
    artist = relationship("ArtistProfile", back_populates="followers")


class EventFollow(Base):
    __tablename__ = "event_follows"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    event_id = Column(Integer, ForeignKey("events.id"))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="followed_events")
    event = relationship("Event", back_populates="followers")


class OTPCode(Base):
    __tablename__ = "otp_codes"
    
    id = Column(Integer, primary_key=True, index=True)
    identifier = Column(String(255), nullable=False, index=True)
    code = Column(String(6), nullable=False)
    otp_type = Column(String(10), nullable=False, default="sms")
    purpose = Column(String(50), nullable=True, default="login")
    expires_at = Column(DateTime(timezone=True), nullable=False)
    is_used = Column(Boolean, default=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class VendorFollow(Base):
    __tablename__ = "vendor_follows"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id"))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="followed_vendors")
    vendor = relationship("VendorProfile", back_populates="followers")


class OrganizerFollow(Base):
    __tablename__ = "organizer_follows"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    organizer_id = Column(Integer, ForeignKey("organizer_profiles.id"))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="followed_organizers")
    organizer = relationship("OrganizerProfile", back_populates="followers")


class UserFollow(Base):
    """Universal follow relationship between any users/accounts across all roles."""
    __tablename__ = "user_follows"

    id = Column(Integer, primary_key=True, index=True)
    follower_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    following_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), default="accepted", nullable=False, index=True)  # accepted, pending, blocked
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    follower = relationship("User", foreign_keys=[follower_id], backref="following_users")
    following = relationship("User", foreign_keys=[following_id], backref="follower_users")

    __table_args__ = (
        UniqueConstraint('follower_id', 'following_id', name='uq_user_follows_follower_following'),
    )


# ===========================================================================
# SOCIAL FEED - Posts, Comments, Likes
# ===========================================================================

class Post(Base):
    """Social feed posts by users"""
    __tablename__ = "posts"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    
    # Content
    content = Column(Text, nullable=False)
    image_url = Column(String(500), nullable=True)
    
    # Optional event tag
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True, index=True)
    
    # Stats
    likes_count = Column(Integer, default=0)
    comments_count = Column(Integer, default=0)
    
    # Moderation
    is_deleted = Column(Boolean, default=False)
    is_flagged = Column(Boolean, default=False)
    flag_reason = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User")


    event = relationship("Event")
    likes = relationship("PostLike", back_populates="post", cascade="all, delete-orphan")
    comments = relationship("Comment", back_populates="post", cascade="all, delete-orphan")


class Comment(Base):
    """Comments on posts"""
    __tablename__ = "comments"
    
    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    
    # Content
    content = Column(Text, nullable=False)
    
    # Moderation
    is_deleted = Column(Boolean, default=False)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    post = relationship("Post", back_populates="comments")
    user = relationship("User")




class PostLike(Base):
    """Likes on posts"""
    __tablename__ = "post_likes"
    
    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    post = relationship("Post", back_populates="likes")
    user = relationship("User")


    
    # Unique constraint - one like per user per post
    __table_args__ = (
        UniqueConstraint('post_id', 'user_id', name='uq_post_likes_post_user'),
        {'sqlite_autoincrement': True},
    )


class PostReport(Base):
    """Reports on posts for moderation"""
    __tablename__ = "post_reports"
    
    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Report details
    reason = Column(String(100), nullable=False)  # spam, inappropriate, harassment, other
    details = Column(Text, nullable=True)
    
    # Status
    status = Column(String(20), default="pending")  # pending, resolved, dismissed
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolved_by = Column(Integer, ForeignKey("users.id"), nullable=True)


class SearchLog(Base):
    __tablename__ = "search_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    query = Column(String(255), nullable=False)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(Integer, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class FeaturedItem(Base):
    __tablename__ = "featured_items"
    
    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(Integer, nullable=False)
    position = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Notification(Base):
    __tablename__ = "notifications"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(50), default="general")
    image_url = Column(String(500), nullable=True)
    
    # Link to related entity
    entity_type = Column(String(50), nullable=True)
    entity_id = Column(Integer, nullable=True)
    
    # Extra payload data (JSON)
    data = Column(JSON, nullable=True)
    
    # Status
    is_read = Column(Boolean, default=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="notifications")


class AdminNotificationLog(Base):
    """History of admin-sent broadcasts (push/email/both), independent of per-user notification rows."""
    __tablename__ = "admin_notification_logs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    channels = Column(JSON, nullable=False, default=list)  # e.g. ["push"], ["email"], ["push", "email"]
    target_role = Column(String(20), default="all")
    image_url = Column(String(500), nullable=True)

    total_recipients = Column(Integer, default=0)
    in_app_sent = Column(Integer, default=0)
    push_sent = Column(Integer, default=0)
    email_sent = Column(Integer, default=0)
    email_failed = Column(Integer, default=0)

    sent_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    endpoint = Column(Text, nullable=False, unique=True)
    p256dh = Column(Text, nullable=False)
    auth = Column(Text, nullable=False)
    device_type = Column(String(20), default="unknown")
    browser = Column(String(20), default="unknown")
    is_active = Column(Boolean, default=True)
    failure_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    last_used = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    user = relationship("User", back_populates="push_subscriptions")


class NativePushToken(Base):
    """APNs (iOS) and FCM (Android) device tokens registered by native mobile app installs."""
    __tablename__ = "native_push_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token = Column(String(512), nullable=False, unique=True)
    platform = Column(String(20), nullable=False, default="ios", index=True)  # ios | android
    device_id = Column(String(128), nullable=True, index=True)
    app_version = Column(String(32), nullable=True)
    failure_count = Column(Integer, nullable=False, default=0)
    is_active = Column(Boolean, nullable=False, default=True)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    
    # Per-category toggles
    signup_alerts = Column(Boolean, default=True)
    messages = Column(Boolean, default=True)
    bookings = Column(Boolean, default=True)
    booking_updates = Column(Boolean, default=True)
    payments = Column(Boolean, default=True)
    verifications = Column(Boolean, default=True)
    subscriptions = Column(Boolean, default=True)
    events = Column(Boolean, default=True)
    event_invitations = Column(Boolean, default=True)
    event_reminders = Column(Boolean, default=True)
    business_enquiries = Column(Boolean, default=True)
    system_alerts = Column(Boolean, default=True)
    marketing = Column(Boolean, default=False)
    artist_updates = Column(Boolean, default=True)
    recommendations = Column(Boolean, default=True)
    social = Column(Boolean, default=True)
    reengagement = Column(Boolean, default=True)
    
    # Global channel toggles
    in_app_enabled = Column(Boolean, default=True)
    push_enabled = Column(Boolean, default=True)
    email_enabled = Column(Boolean, default=True)
    sms_enabled = Column(Boolean, default=False)
    morning_reminders_enabled = Column(Boolean, default=True)
    weekly_digest_enabled = Column(Boolean, default=True)
    
    # Quiet hours (stored as "HH:MM" strings)
    quiet_hours_enabled = Column(Boolean, default=True)
    quiet_hours_start = Column(String(5), nullable=True)
    quiet_hours_end = Column(String(5), nullable=True)
    preferred_delivery_hour = Column(Integer, default=18)
    
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    user = relationship("User", back_populates="notification_preferences")


class UserActivity(Base):
    """Real activity tracking with weighted event points for smart personalization."""
    __tablename__ = "user_activities"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    action_type = Column(String(50), nullable=False, index=True)
    entity_type = Column(String(50), nullable=True)
    entity_id = Column(Integer, nullable=True)
    weight = Column(Float, default=1.0)
    metadata_json = Column("metadata", JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    user = relationship("User")




class UserActivityEvent(Base):
    """Lightweight click-tracking and engagement telemetry for 30-day rolling affinity profiles."""
    __tablename__ = "user_activity_events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    action_type = Column(String(50), nullable=False, index=True)
    entity_type = Column(String(30), nullable=False, index=True)  # event | artist | venue | city
    entity_id = Column(Integer, nullable=True, index=True)
    city = Column(String(60), nullable=True, index=True)
    genres = Column(JSON, nullable=True)  # array of genre tags
    weight = Column(Float, default=1.0, nullable=False)
    metadata_json = Column("metadata", JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    user = relationship("User")

    __table_args__ = (
        Index("ix_uae_user_created", "user_id", "created_at"),
    )


class UserInterest(Base):
    """Dynamic interest scores calculated with recency decay across music genres & categories."""
    __tablename__ = "user_interests"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(50), nullable=False, index=True)
    score = Column(Float, default=0.0)
    interaction_count = Column(Integer, default=0)
    last_interaction_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User")




class ScheduledNotification(Base):
    """Durable queue & dispatch history for automated smart notifications."""
    __tablename__ = "scheduled_notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String(50), nullable=False)
    priority = Column(String(20), default="normal")  # critical, high, normal, low
    channel = Column(String(20), default="all")      # all, push, in_app, email
    scheduled_for_utc = Column(DateTime(timezone=True), nullable=False, index=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(20), default="pending", index=True)  # pending, delivered, skipped, failed, cancelled
    idempotency_key = Column(String(255), unique=True, index=True, nullable=True)
    error_reason = Column(Text, nullable=True)
    retry_count = Column(Integer, default=0)
    data = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")




class SmartNotificationRule(Base):
    """Configurable automated notification rules managed in Admin Dashboard."""
    __tablename__ = "smart_notification_rules"

    id = Column(Integer, primary_key=True, index=True)
    rule_key = Column(String(50), unique=True, nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(50), nullable=False)
    is_enabled = Column(Boolean, default=True)
    frequency_cap_daily = Column(Integer, default=3)
    frequency_cap_weekly = Column(Integer, default=10)
    min_interest_score = Column(Float, default=2.0)
    last_run_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    @property
    def is_active(self) -> bool:
        return bool(self.is_enabled)

    @is_active.setter
    def is_active(self, value: bool):
        self.is_enabled = bool(value)

    @property
    def priority(self) -> str:
        if self.rule_key in ("event_countdown_24h", "event_cancellation"):
            return "critical"
        elif self.rule_key in ("event_countdown_48h", "ticket_closing_soon"):
            return "high"
        return "normal"

    @property
    def cooldown_hours(self) -> int:
        return 24

    @property
    def config(self) -> dict:
        return {
            "frequency_cap_daily": self.frequency_cap_daily,
            "frequency_cap_weekly": self.frequency_cap_weekly,
            "min_interest_score": self.min_interest_score,
        }



# ===========================================================================
# RECAPS - Event Photo Highlights Feature
# ===========================================================================

class Recap(Base):
    """
    Recaps - Event Photo Highlights
    Businesses/Organizers can post photos from past events (max 20 photos)
    to showcase the experience for users
    """
    __tablename__ = "recaps"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Reference to the event
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    organizer_id = Column(Integer, ForeignKey("organizer_profiles.id"), nullable=False)
    
    # Recap Info
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    
    # Photos (max 20)
    photos = Column(JSON, nullable=False, default=list)  # Array of photo URLs
    photo_album_url = Column(String(1000), nullable=True)
    
    # Stats
    views_count = Column(Integer, default=0)
    likes_count = Column(Integer, default=0)
    
    # Status
    status = Column(Enum(RecapStatus), default=RecapStatus.DRAFT)
    
    # Publishing
    published_at = Column(DateTime(timezone=True), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    event = relationship("Event")
    organizer = relationship("OrganizerProfile")
    likes = relationship("RecapLike", back_populates="recap")


class RecapLike(Base):
    """User likes on recaps"""
    __tablename__ = "recap_likes"
    
    id = Column(Integer, primary_key=True, index=True)
    recap_id = Column(Integer, ForeignKey("recaps.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    recap = relationship("Recap", back_populates="likes")
    
    # Unique constraint
    __table_args__ = (
        {'sqlite_autoincrement': True},
    )


# ===========================================================================
# ADMIN DASHBOARD - Ads, CMS, Settings, Logs
# ===========================================================================

class AdPosition(str, enum.Enum):
    HOMEPAGE_HERO = "homepage_hero"
    HOMEPAGE_SIDEBAR = "homepage_sidebar"
    EVENTS_PAGE = "events_page"
    ARTISTS_PAGE = "artists_page"
    MOBILE_BANNER = "mobile_banner"
    INTRO_SCREEN = "intro_screen"


class AdStatus(str, enum.Enum):
    ACTIVE = "active"
    PAUSED = "paused"
    SCHEDULED = "scheduled"
    EXPIRED = "expired"


class Ad(Base):
    """Advertisement banners for the platform"""
    __tablename__ = "ads"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Ad content
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    image_url = Column(String(500), nullable=True)
    link_url = Column(String(500), nullable=True)
    
    # Placement & targeting
    position = Column(Enum(AdPosition), default=AdPosition.HOMEPAGE_SIDEBAR)
    city = Column(Enum(City), nullable=True)  # Target specific city or NULL for all
    
    # Status & scheduling
    status = Column(Enum(AdStatus), default=AdStatus.PAUSED)
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    
    # Performance tracking
    impressions = Column(Integer, default=0)
    clicks = Column(Integer, default=0)
    budget = Column(Float, nullable=True)
    
    # Targeting options
    target_audience = Column(JSON, nullable=True)  # e.g., {"roles": ["user", "artist"]}
    
    # Created by
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class CMSPage(Base):
    """CMS pages for static content"""
    __tablename__ = "cms_pages"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Page identification
    slug = Column(String(100), unique=True, nullable=False, index=True)
    title = Column(String(200), nullable=False)
    title_cn = Column(String(200), nullable=True)
    
    # Content
    content = Column(Text, nullable=True)
    content_cn = Column(Text, nullable=True)
    
    # SEO
    meta_description = Column(String(500), nullable=True)
    meta_keywords = Column(String(500), nullable=True)
    
    # Status
    is_published = Column(Boolean, default=False)
    published_at = Column(DateTime(timezone=True), nullable=True)
    
    # Author
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class CMSBanner(Base):
    """CMS banners for homepage and other pages"""
    __tablename__ = "cms_banners"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Banner content
    title = Column(String(200), nullable=False)
    subtitle = Column(String(500), nullable=True)
    image_url = Column(String(500), nullable=False)
    link_url = Column(String(500), nullable=True)
    
    # Placement
    page = Column(String(50), default="homepage")  # homepage, events, artists, etc.
    position = Column(String(50), default="hero")  # hero, sidebar, footer
    
    # Display order
    sort_order = Column(Integer, default=0)
    
    # Status
    is_active = Column(Boolean, default=True)
    
    # Scheduling
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class SystemSetting(Base):
    """System configuration settings"""
    __tablename__ = "system_settings"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Setting identification
    key = Column(String(100), unique=True, nullable=False, index=True)
    value = Column(Text, nullable=True)
    value_type = Column(String(20), default="string")  # string, int, float, bool, json
    
    # Description for admin UI
    description = Column(String(500), nullable=True)
    category = Column(String(50), default="general")  # general, payment, email, etc.
    
    # Editable flag
    is_editable = Column(Boolean, default=True)
    
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    updated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class CommissionRate(Base):
    """Commission rates by city"""
    __tablename__ = "commission_rates"
    
    id = Column(Integer, primary_key=True, index=True)
    
    city = Column(Enum(City), nullable=True)  # NULL for default rate
    rate = Column(Float, nullable=False, default=0.10)  # 0.10 = 10%
    
    # Description
    description = Column(String(200), nullable=True)
    
    # Effective dates
    effective_from = Column(DateTime(timezone=True), server_default=func.now())
    effective_to = Column(DateTime(timezone=True), nullable=True)
    
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    updated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class AdminRole(Base):
    """Custom admin roles for RBAC"""
    __tablename__ = "admin_roles"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    description = Column(String(500), nullable=True)
    permissions = Column(JSON, nullable=False, default=list)
    is_system = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class AdminActivityLog(Base):
    """Admin activity logging"""
    __tablename__ = "admin_activity_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Who performed the action
    admin_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    admin_name = Column(String(200), nullable=True)
    
    # Action details
    action = Column(String(50), nullable=False)  # create, update, delete, verify, etc.
    entity_type = Column(String(50), nullable=False)  # user, event, business, etc.
    entity_id = Column(Integer, nullable=True)
    entity_name = Column(String(200), nullable=True)
    
    # Additional details
    details = Column(JSON, nullable=True)
    ip_address = Column(String(50), nullable=True)
    user_agent = Column(String(500), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class SecurityLog(Base):
    """Security audit logs"""
    __tablename__ = "security_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Event details
    event_type = Column(String(50), nullable=False)  # login, logout, failed_login, permission_denied, etc.
    severity = Column(String(20), default="info")  # info, warning, error, critical
    
    # User info
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    user_email = Column(String(255), nullable=True)
    
    # Request details
    ip_address = Column(String(50), nullable=True)
    user_agent = Column(String(500), nullable=True)
    endpoint = Column(String(500), nullable=True)
    method = Column(String(10), nullable=True)
    
    # Additional data
    details = Column(JSON, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())



# ===========================================================================
# COMMUNITY FEED MODELS - Posts, Comments, Likes, Shares
# ===========================================================================

class CommunitySection(Base):
    """Community sections/categories"""
    __tablename__ = "community_sections"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    slug = Column(String(100), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    icon = Column(String(100), nullable=True)
    sort_order = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    posts = relationship("CommunityPost", back_populates="section")
    creator = relationship("User", foreign_keys=[created_by])


class CommunityPost(Base):
    """Community posts about past events"""
    __tablename__ = "community_posts"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Author
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    author_type = Column(String(20), default="user")
    
    # Guest author info
    guest_id = Column(String(64), nullable=True, index=True)
    guest_name = Column(String(100), nullable=True)
    guest_email = Column(String(255), nullable=True)
    
    # Content
    title = Column(String(255), nullable=True)
    content = Column(Text, nullable=False)
    images = Column(JSON, nullable=True)  # Array of image URLs
    videos = Column(JSON, nullable=True)  # Array of video URLs
    tagged_user_ids = Column(JSON, default=list, nullable=True)
    
    # Optional: Link to an event
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    
    # Section
    section_id = Column(Integer, ForeignKey("community_sections.id"), nullable=True)
    
    # Stats
    likes_count = Column(Integer, default=0)
    comments_count = Column(Integer, default=0)
    shares_count = Column(Integer, default=0)
    view_count = Column(Integer, default=0)
    
    # Visibility / Moderation
    is_visible = Column(Boolean, default=True)
    is_approved = Column(Boolean, default=True)
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="community_posts")
    event = relationship("Event", back_populates="community_posts")
    section = relationship("CommunitySection", back_populates="posts")
    comments = relationship("CommunityComment", back_populates="post", cascade="all, delete-orphan")
    likes = relationship("CommunityLike", back_populates="post", cascade="all, delete-orphan")


class CommunityComment(Base):
    """Comments on community posts"""
    __tablename__ = "community_comments"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Post being commented on
    post_id = Column(Integer, ForeignKey("community_posts.id"), nullable=False)
    
    # Author
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Guest author info
    guest_id = Column(String(64), nullable=True, index=True)
    guest_name = Column(String(100), nullable=True)
    guest_email = Column(String(255), nullable=True)
    
    # Content
    content = Column(Text, nullable=False)
    
    # For nested replies (optional)
    parent_comment_id = Column(Integer, ForeignKey("community_comments.id"), nullable=True)
    
    # Stats / Moderation / Reactions
    like_count = Column(Integer, default=0)
    reactions = Column(JSON, default=dict)
    is_approved = Column(Boolean, default=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    post = relationship("CommunityPost", back_populates="comments")
    user = relationship("User", back_populates="community_comments")
    replies = relationship("CommunityComment", backref="parent", remote_side=[id])
    comment_likes = relationship("CommunityCommentLike", back_populates="comment", cascade="all, delete-orphan")


class CommunityLike(Base):
    """Likes on community posts"""
    __tablename__ = "community_likes"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Post being liked
    post_id = Column(Integer, ForeignKey("community_posts.id"), nullable=False, index=True)
    
    # User who liked
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    
    # Guest liker info
    guest_id = Column(String(64), nullable=True, index=True)
    
    # Timestamp
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    post = relationship("CommunityPost", back_populates="likes")
    user = relationship("User", back_populates="community_likes")
    
    # Unique constraint: one like per user per post
    __table_args__ = (
        UniqueConstraint('post_id', 'user_id', name='uq_community_likes_post_user'),
        {'sqlite_autoincrement': True},
    )


class CommunityCommentLike(Base):
    """Likes on community comments"""
    __tablename__ = "community_comment_likes"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Comment being liked
    comment_id = Column(Integer, ForeignKey("community_comments.id"), nullable=False)
    
    # User who liked
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Guest liker info
    guest_id = Column(String(64), nullable=True, index=True)
    
    # Timestamp
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    comment = relationship("CommunityComment", back_populates="comment_likes")
    user = relationship("User", back_populates="community_comment_likes")
    
    # Unique constraint
    __table_args__ = (
        {'sqlite_autoincrement': True},
    )


class CommunityShare(Base):
    """Shares of community posts"""
    __tablename__ = "community_shares"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Post being shared
    post_id = Column(Integer, ForeignKey("community_posts.id"), nullable=False)
    
    # User who shared
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Guest sharer info
    guest_id = Column(String(64), nullable=True)
    
    # Platform (optional, for analytics)
    platform = Column(String(50), nullable=True)  # 'internal', 'wechat', 'facebook', etc.
    
    # Timestamp
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    post = relationship("CommunityPost")
    user = relationship("User")





# ==================== SUBSCRIPTION SYSTEM MODELS ====================

class SubscriptionPlan(str, enum.Enum):
    BASIC = "basic"
    PRO = "pro"
    PREMIUM = "premium"


class SubscriptionStatus(str, enum.Enum):
    PENDING = "pending"
    ACTIVE = "active"
    EXPIRED = "expired"
    CANCELLED = "cancelled"


class TicketOrderStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"
    USED = "used"


class SubscriptionPlanConfig(Base):
    """Configuration for subscription plans with role-based pricing"""
    __tablename__ = "subscription_plan_configs"
    
    id = Column(Integer, primary_key=True, index=True)
    plan_type = Column(Enum(SubscriptionPlan), nullable=False)
    role = Column(Enum(UserRole), nullable=False)  # business, vendor, artist
    billing_period = Column(String(20), default="monthly")  # monthly | yearly
    price = Column(Float, nullable=False)
    duration_days = Column(Integer, default=30)
    features = Column(JSON, default=list)  # List of feature keys
    event_limit = Column(Integer, nullable=True)  # For business: events per month
    featured_listing = Column(Boolean, default=False)
    analytics_access = Column(Boolean, default=False)
    priority_support = Column(Boolean, default=False)
    custom_branding = Column(Boolean, default=False)
    push_notifications = Column(Boolean, default=False)
    verified_badge = Column(Boolean, default=False)
    homepage_spotlight = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class Subscription(Base):
    """User subscriptions"""
    __tablename__ = "subscriptions"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    role = Column(Enum(UserRole), nullable=False)
    plan_type = Column(Enum(SubscriptionPlan), nullable=False)
    billing_period = Column(String(20), nullable=True)  # monthly | yearly | lifetime (admin-granted)
    price = Column(Float, nullable=False)
    status = Column(Enum(SubscriptionStatus), default=SubscriptionStatus.PENDING)
    
    # Payment info
    payment_method = Column(Enum(PaymentMethod), nullable=True)
    payment_reference = Column(String(255), nullable=True)  # YOOPAY reference / Manual Reference
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payment_screenshot = Column(String(500), nullable=True)  # URL to payment proof
    
    # Dates
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    
    # Trial flag
    is_trial = Column(Boolean, default=False)
    
    # User cancellation (paid plans keep access until end_date; nothing auto-renews)
    cancelled_at = Column(DateTime(timezone=True), nullable=True)
    cancel_reason = Column(Text, nullable=True)
    
    # Admin approval
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    admin_notes = Column(Text, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", foreign_keys=[user_id], back_populates="subscriptions")
    approver = relationship("User", foreign_keys=[approved_by])


class TicketOrder(Base):
    """Ticket orders with manual approval"""
    __tablename__ = "ticket_orders"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    
    # Payment proof
    payment_screenshot = Column(String(500), nullable=True)  # Nullable: buyer-confirmed orders may lack a screenshot
    payment_amount = Column(Float, nullable=False)
    payment_date = Column(Date, nullable=True)
    payment_reference = Column(String(100), nullable=True)
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payer_name = Column(String(100), nullable=True)
    payer_notes = Column(Text, nullable=True)
    screenshot_uploaded_at = Column(DateTime(timezone=True), nullable=True)
    # One-tap "I completed the payment" confirmation from the mobile buyer
    # (returning from Alipay/WeChat via deep-link). Triggers an instant
    # organizer notification so approval can happen in seconds.
    buyer_confirmed_at = Column(DateTime(timezone=True), nullable=True, index=True)
    
    # Guest order info (for organizer/staff-created tickets)
    guest_name = Column(String(150), nullable=True)
    guest_email = Column(String(255), nullable=True)
    guest_phone = Column(String(50), nullable=True)
    is_guest_order = Column(Boolean, default=False)
    
    # Order status
    status = Column(Enum(TicketOrderStatus), default=TicketOrderStatus.PENDING, index=True)
    quantity = Column(Integer, default=1)
    ticket_tier_id = Column(Integer, ForeignKey("ticket_tiers.id"), nullable=True)
    
    # QR Code for approved ticket (base64 data-URI PNG; Text to avoid the
    # 1500-char varchar overflow that could fail approvals on PostgreSQL)
    ticket_qr_code = Column(Text, nullable=True)  # base64 data-URI QR image
    ticket_code = Column(String(100), unique=True, nullable=True)  # Unique ticket code
    
    # Auto-approval tracking
    tickets_generated = Column(Integer, default=0)
    auto_approved = Column(Boolean, default=False)
    cancelled_at = Column(DateTime(timezone=True), nullable=True)
    cancel_reason = Column(String(500), nullable=True)
    validation_notes = Column(Text, nullable=True)
    
    # Organizer approval
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    
    # Promoter & Referral tracking
    event_promoter_id = Column(Integer, ForeignKey("event_promoters.id"), nullable=True)
    referral_code = Column(String(50), nullable=True, index=True)
    discount_applied = Column(Float, default=0.0)
    final_amount = Column(Float, nullable=True)
    
    # Usage tracking
    used_at = Column(DateTime(timezone=True), nullable=True)
    used_by = Column(Integer, ForeignKey("users.id"), nullable=True)  # Who scanned it
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    event = relationship("Event", back_populates="ticket_orders")
    user = relationship("User", foreign_keys=[user_id], back_populates="ticket_orders")
    reviewer = relationship("User", foreign_keys=[reviewed_by])
    tickets = relationship("Ticket", back_populates="ticket_order")
    event_promoter = relationship("EventPromoter", back_populates="ticket_orders")


class ProductOrder(Base):
    """Product orders with manual approval"""
    __tablename__ = "product_orders"
    
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Payment proof
    payment_screenshot = Column(String(500), nullable=False)
    payment_amount = Column(Float, nullable=False)
    payer_name = Column(String(100), nullable=True)
    payer_notes = Column(Text, nullable=True)
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payment_reference = Column(String(100), nullable=True)
    
    # Order status (reuse TicketOrderStatus values)
    status = Column(Enum(TicketOrderStatus), default=TicketOrderStatus.PENDING, index=True)
    
    # QR Code for approved order
    order_qr_code = Column(String(1500), nullable=True)
    order_code = Column(String(255), unique=True, nullable=True, index=True)
    
    # Vendor approval
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    
    # Usage tracking
    used_at = Column(DateTime(timezone=True), nullable=True)
    used_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    product = relationship("Product", back_populates="product_orders")
    user = relationship("User", foreign_keys=[user_id], back_populates="product_orders")
    reviewer = relationship("User", foreign_keys=[reviewed_by])


class EventPaymentQR(Base):
    """Organizer's payment QR codes for events"""
    __tablename__ = "event_payment_qrs"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False, unique=True)
    organizer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # QR Images
    wechat_pay_qr = Column(String(500), nullable=True)
    alipay_qr = Column(String(500), nullable=True)
    
    # Instructions
    payment_instructions = Column(Text, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    event = relationship("Event", back_populates="payment_qr")


class SubscriptionFeatureUsage(Base):
    """Track feature usage for subscription limits"""
    __tablename__ = "subscription_feature_usage"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=False)
    feature_type = Column(String(50), nullable=False)  # 'event_created', 'media_upload', etc.
    usage_count = Column(Integer, default=0)
    period_start = Column(DateTime(timezone=True), nullable=False)
    period_end = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


# Update User model relationships (add to User class)
# These will be added via back_populates in the actual User class


# ==================== TABLE RESERVATION SYSTEM (BOTTLE SERVICE) ====================

class TablePackage(Base):
    """Table reservation packages (Bottle Service tiers)"""
    __tablename__ = "table_packages"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    business_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Package Details
    name = Column(String(100), nullable=False)  # e.g., "VIP", "VVIP", "Premium Gold"
    price = Column(Float, nullable=False)
    description = Column(Text, nullable=True)
    
    # Included items (drinks, perks, etc.)
    included_items = Column(JSON, default=list)  # ["2 bottles of Champagne", "1 Shisha", "VIP seating"]
    drinks = Column(JSON, default=list)  # Structured drink list
    extras = Column(JSON, default=list)  # Additional perks
    
    # Capacity
    ticket_quantity = Column(Integer, default=0)  # Tickets included
    max_people = Column(Integer, nullable=True)  # Max people at table
    total_tables = Column(Integer, default=1)  # Total tables available for booking
    
    # Display settings
    display_order = Column(Integer, default=0)  # For custom sorting
    is_active = Column(Boolean, default=True)
    
    # Media
    image_url = Column(String(500), nullable=True)
    drink_menu_image_url = Column(String(500), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    event = relationship("Event", back_populates="table_packages")
    business = relationship("User", foreign_keys=[business_id])
    orders = relationship("TableOrder", back_populates="table_package", cascade="all, delete-orphan")


class TableOrderStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"
    USED = "used"


class TableOrder(Base):
    """Table reservation orders"""
    __tablename__ = "table_orders"
    
    id = Column(Integer, primary_key=True, index=True)
    table_package_id = Column(Integer, ForeignKey("table_packages.id"), nullable=False)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    business_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Contact Info
    contact_name = Column(String(100), nullable=True)
    contact_phone = Column(String(20), nullable=True)
    contact_email = Column(String(255), nullable=True)
    guest_count = Column(Integer, nullable=True)  # Number of guests
    special_requests = Column(Text, nullable=True)
    
    # Payment
    payment_screenshot = Column(String(500), nullable=True)
    payment_amount = Column(Float, nullable=False)
    payment_notes = Column(Text, nullable=True)
    payment_proof_hash = Column(String(64), nullable=True, index=True)
    payment_reference = Column(String(100), nullable=True)
    
    # Status
    status = Column(Enum(TableOrderStatus), default=TableOrderStatus.PENDING)
    
    # Business Review
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    admin_notes = Column(Text, nullable=True)
    
    # QR Code for approved table order
    ticket_qr_code = Column(Text, nullable=True)
    ticket_code = Column(String(100), unique=True, nullable=True)

    # Usage tracking
    used_at = Column(DateTime(timezone=True), nullable=True)
    used_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    # Financial snapshot + drink selection (calculated server-side at booking time)
    ticket_price_snapshot = Column(Float, nullable=True)
    allocation_amount = Column(Float, nullable=True)
    drink_allowance = Column(Float, nullable=True)
    allowance_used = Column(Float, default=0)
    drink_selections = Column(JSON, nullable=True)  # confirmed: [{item_id, name, qty, unit_price, mixers, line_total}]
    guest_names = Column(JSON, nullable=True)

    # Upgrade request workflow (string values: none/pending/approved/declined —
    # plain VARCHAR so existing PostgreSQL tables need no enum type changes)
    upgrade_request = Column(JSON, nullable=True)  # {item_id, name, qty, price_snapshot, estimated_extra, notes, payment_preference}
    upgrade_status = Column(String(20), nullable=False, default="none")
    upgrade_final_price = Column(Float, nullable=True)
    upgrade_payment_status = Column(String(30), nullable=True)  # pending/paid_online/at_venue/waived

    # Per-guest ticket generation (idempotent via tickets_generated)
    tickets_generated = Column(Integer, default=0)
    buyer_confirmed_at = Column(DateTime(timezone=True), nullable=True, index=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    table_package = relationship("TablePackage", back_populates="orders")
    event = relationship("Event", back_populates="table_orders")
    user = relationship("User", foreign_keys=[user_id], back_populates="table_orders")
    business = relationship("User", foreign_keys=[business_id])
    reviewer = relationship("User", foreign_keys=[reviewed_by])


class DrinkItem(Base):
    """Organizer-managed drink menu.

    Rows with event_id NULL are the organizer's reusable master menu.
    Rows with event_id set are event-specific: either an override of a master
    item (master_item_id set, event_price overrides) or a standalone event item.
    """
    __tablename__ = "drink_items"

    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True, index=True)
    master_item_id = Column(Integer, ForeignKey("drink_items.id"), nullable=True)

    name = Column(String(200), nullable=False)
    category = Column(String(50), nullable=False, default="other", index=True)
    description = Column(String(500), nullable=True)

    # Master/default price; event rows use event_price when set, else fall back to price
    price = Column(Float, nullable=False, default=0)
    event_price = Column(Float, nullable=True)

    # Mixers
    supports_mixers = Column(Boolean, default=False)
    allowed_mixers = Column(JSON, nullable=True)        # ["Red Bull","Tonic","Cola",...]
    mixer_included_qty = Column(Integer, default=0)     # per bottle/package, organizer-configured
    mixer_extra_price = Column(Float, default=0)        # charge per mixer beyond inclusion

    is_active = Column(Boolean, default=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    business = relationship("User", foreign_keys=[business_id])
    event = relationship("Event", foreign_keys=[event_id])


class ModerationReport(Base):
    """Unified moderation reports for events, users, comments, messages"""
    __tablename__ = "moderation_reports"
    
    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(50), nullable=False)  # event, user, comment, message, post
    entity_id = Column(Integer, nullable=False)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Report details
    reason = Column(String(100), nullable=False)
    details = Column(Text, nullable=True)
    severity = Column(String(20), default="medium")  # low, medium, high
    
    # Status
    status = Column(String(20), default="pending")  # pending, resolved, dismissed
    resolution_action = Column(String(50), nullable=True)  # remove, warn, ban, none
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Relationships
    reporter = relationship("User", foreign_keys=[reporter_id])
    resolver = relationship("User", foreign_keys=[resolved_by])


class ApiKey(Base):
    """API keys for integrations"""
    __tablename__ = "api_keys"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    key_prefix = Column(String(8), nullable=False)
    key_hash = Column(String(255), nullable=False)
    
    # Status
    is_active = Column(Boolean, default=True)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    
    # Ownership
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    creator = relationship("User", foreign_keys=[created_by])


class Webhook(Base):
    """Webhook endpoints"""
    __tablename__ = "webhooks"
    
    id = Column(Integer, primary_key=True, index=True)
    url = Column(String(500), nullable=False)
    events = Column(JSON, default=list)
    secret = Column(String(255), nullable=True)
    
    # Status
    status = Column(String(20), default="active")  # active, failed, inactive
    failure_count = Column(Integer, default=0)
    last_triggered_at = Column(DateTime(timezone=True), nullable=True)
    
    # Ownership
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    creator = relationship("User", foreign_keys=[created_by])


class Integration(Base):
    """Third-party service integrations"""
    __tablename__ = "integrations"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    slug = Column(String(50), nullable=False, unique=True)
    description = Column(Text, nullable=True)
    icon = Column(String(255), nullable=True)
    
    # Configuration
    config = Column(JSON, default=dict)
    
    # Status
    enabled = Column(Boolean, default=False)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class PromoCode(Base):
    """Promo codes for events"""
    __tablename__ = "promo_codes"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    business_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    code = Column(String(50), nullable=False)
    discount_type = Column(String(20), default="percentage")  # percentage, fixed
    discount_value = Column(Float, default=0.0)
    max_uses = Column(Integer, nullable=True)
    used_count = Column(Integer, default=0)
    valid_until = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, default=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PromoterProfile(Base):
    """Promoter profile for users who promote events"""
    __tablename__ = "promoter_profiles"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True)
    
    # Referral identity
    referral_code = Column(String(50), unique=True, nullable=False, index=True)
    
    # Performance stats
    total_referrals = Column(Integer, default=0)
    total_conversions = Column(Integer, default=0)
    total_sales = Column(Float, default=0.0)
    total_commission = Column(Float, default=0.0)
    total_paid_out = Column(Float, default=0.0)
    pending_commission = Column(Float, default=0.0)
    
    # Settings
    tier = Column(Enum(PromoterTier), default=PromoterTier.BASIC)
    commission_rate = Column(Float, default=10.0)  # default %
    is_active = Column(Boolean, default=True)
    
    # Payment info for payouts
    payment_method = Column(String(50), nullable=True)  # wechat, alipay, bank
    payment_account = Column(String(255), nullable=True)
    payment_name = Column(String(100), nullable=True)
    
    # Contact
    contact_phone = Column(String(20), nullable=True)
    contact_wechat = Column(String(100), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", backref="promoter_profile")
    event_promoters = relationship("EventPromoter", back_populates="promoter")
    payouts = relationship("PromoterPayout", back_populates="promoter")


class EventPromoter(Base):
    """Junction table: promoters assigned to specific events"""
    __tablename__ = "event_promoters"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    promoter_id = Column(Integer, ForeignKey("promoter_profiles.id"), nullable=False)
    
    # Unique referral code for this event-promoter pair
    referral_code = Column(String(50), unique=True, nullable=False, index=True)
    
    # Custom settings per event (override defaults)
    commission_rate = Column(Float, nullable=True)  # null = use event default
    discount_percent = Column(Float, nullable=True)  # null = use event default
    max_discount_amount = Column(Float, nullable=True)
    
    # Status
    status = Column(Enum(EventPromoterStatus), default=EventPromoterStatus.PENDING)
    assigned_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    assigned_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Display name (override user's profile name)
    promoter_name = Column(String(100), nullable=True)
    
    # Performance
    clicks = Column(Integer, default=0)
    conversions = Column(Integer, default=0)
    tickets_sold = Column(Integer, default=0)
    revenue_generated = Column(Float, default=0.0)
    commission_earned = Column(Float, default=0.0)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    event = relationship("Event", back_populates="event_promoters")
    promoter = relationship("PromoterProfile", back_populates="event_promoters")
    ticket_orders = relationship("TicketOrder", back_populates="event_promoter")
    referrals = relationship("PromoterReferral", back_populates="event_promoter")


class PromoterReferral(Base):
    """Tracks individual referral clicks and conversions"""
    __tablename__ = "promoter_referrals"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    event_promoter_id = Column(Integer, ForeignKey("event_promoters.id"), nullable=False)
    referral_code = Column(String(50), nullable=False, index=True)
    
    # Visitor info
    ip_address = Column(String(45), nullable=True)
    user_agent = Column(String(500), nullable=True)
    visitor_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Conversion tracking
    converted = Column(Boolean, default=False)
    ticket_order_id = Column(Integer, ForeignKey("ticket_orders.id"), nullable=True)
    conversion_value = Column(Float, nullable=True)
    commission_amount = Column(Float, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    converted_at = Column(DateTime(timezone=True), nullable=True)
    
    # Relationships
    event = relationship("Event", back_populates="promoter_referrals")
    event_promoter = relationship("EventPromoter", back_populates="referrals")


class PromoterPayout(Base):
    """Commission payout records"""
    __tablename__ = "promoter_payouts"
    
    id = Column(Integer, primary_key=True, index=True)
    promoter_id = Column(Integer, ForeignKey("promoter_profiles.id"), nullable=False)
    
    amount = Column(Float, nullable=False)
    status = Column(String(20), default="pending")  # pending, processing, paid, rejected
    
    period_start = Column(DateTime(timezone=True), nullable=True)
    period_end = Column(DateTime(timezone=True), nullable=True)
    
    payment_method = Column(String(50), nullable=True)
    payment_account = Column(String(255), nullable=True)
    payment_reference = Column(String(100), nullable=True)
    
    notes = Column(Text, nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    paid_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    promoter = relationship("PromoterProfile", back_populates="payouts")


# ============================================================================
# SIA - Sound It Assistant
# ============================================================================

class AssistantSession(Base):
    """Chat session with SIA"""
    __tablename__ = "assistant_sessions"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(200), nullable=True)
    context_json = Column(JSON, default=dict)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="assistant_sessions")
    messages = relationship("AssistantMessage", back_populates="session", cascade="all, delete-orphan", order_by="AssistantMessage.created_at.asc()")


class AssistantMessage(Base):
    """Individual message in an assistant session"""
    __tablename__ = "assistant_messages"
    
    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("assistant_sessions.id"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user, assistant, system
    content = Column(Text, nullable=False)
    payload_json = Column(JSON, nullable=True)  # structured data: draft_id, extracted_event, etc.
    
    # SIA intelligence/logging fields
    source = Column(String(20), nullable=True)  # faq, ai, api, fallback
    confidence = Column(Float, nullable=True)
    intent_detected = Column(String(50), nullable=True)
    resolved = Column(Boolean, default=False)
    escalated_to_human = Column(Boolean, default=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    session = relationship("AssistantSession", back_populates="messages")


class AssistantDraftStatus(str, enum.Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    DISCARDED = "discarded"


class AssistantDraftType(str, enum.Enum):
    EVENT = "event"
    PRODUCT = "product"


class AssistantDraft(Base):
    """AI-generated draft event or product pending user review"""
    __tablename__ = "assistant_drafts"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    draft_type = Column(Enum(AssistantDraftType), nullable=False)
    status = Column(Enum(AssistantDraftStatus), default=AssistantDraftStatus.DRAFT)
    title = Column(String(300), nullable=True)  # extracted title for display
    payload_json = Column(JSON, default=dict)  # full extracted data
    source_media_url = Column(String(500), nullable=True)  # uploaded flyer/menu
    published_event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    published_product_ids = Column(JSON, default=list)  # list of created product ids
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="assistant_drafts")
    published_event = relationship("Event")


class AssistantFAQ(Base):
    """FAQ knowledge base for SIA"""
    __tablename__ = "assistant_faq"
    
    id = Column(Integer, primary_key=True, index=True)
    faq_id = Column(String(100), unique=True, nullable=False, index=True)
    category = Column(String(50), nullable=True, index=True)
    question_patterns = Column(JSON, default=list)  # list of matching phrases
    answer = Column(Text, nullable=False)
    usage_count = Column(Integer, default=0)
    helpful_count = Column(Integer, default=0)
    not_helpful_count = Column(Integer, default=0)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class AssistantUnansweredQuestion(Base):
    """Questions SIA couldn't answer, queued for admin review"""
    __tablename__ = "assistant_unanswered"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    question = Column(Text, nullable=False)
    context = Column(Text, nullable=True)
    status = Column(String(30), default="pending", index=True)  # pending, reviewed, added_to_faq, ignored
    admin_notes = Column(Text, nullable=True)
    suggested_answer = Column(Text, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="assistant_unanswered")


class NewsletterSubscriber(Base):
    """Subscribers to Sound It's weekly entertainment & nightlife newsletter."""
    __tablename__ = "newsletter_subscribers"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=True)
    source = Column(String(60), default="footer", nullable=False)  # footer, modal, checkout, profile
    frequency = Column(String(30), default="weekly", nullable=False)  # weekly, twice_weekly
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    last_sent_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    unsubscribed_at = Column(DateTime(timezone=True), nullable=True)


class Reel(Base):
    """Short-form vertical video reels for entertainment, DJs, events & recaps."""
    __tablename__ = "reels"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True, index=True)
    video_url = Column(String(1000), nullable=False)
    thumbnail_url = Column(String(1000), nullable=True)
    caption = Column(Text, nullable=True)
    hashtags = Column(JSON, default=list)
    tagged_user_ids = Column(JSON, default=list, nullable=True)
    venue_name = Column(String(255), nullable=True)
    city = Column(String(100), nullable=True, index=True)
    music_title = Column(String(255), nullable=True)
    likes_count = Column(Integer, default=0, nullable=False)
    comments_count = Column(Integer, default=0, nullable=False)
    shares_count = Column(Integer, default=0, nullable=False)
    saves_count = Column(Integer, default=0, nullable=False)
    views_count = Column(Integer, default=0, nullable=False)
    is_featured = Column(Boolean, default=False, index=True)
    status = Column(String(30), default="published", index=True)  # published, pending, hidden, rejected
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User")


    event = relationship("Event")


class ReelLike(Base):
    """Likes on a Reel."""
    __tablename__ = "reel_likes"

    id = Column(Integer, primary_key=True, index=True)
    reel_id = Column(Integer, ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ReelComment(Base):
    """Comments on a Reel."""
    __tablename__ = "reel_comments"

    id = Column(Integer, primary_key=True, index=True)
    reel_id = Column(Integer, ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    content = Column(Text, nullable=False)
    parent_comment_id = Column(Integer, ForeignKey("reel_comments.id", ondelete="CASCADE"), nullable=True)
    likes_count = Column(Integer, default=0)
    reactions = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")


    replies = relationship("ReelComment", backref="parent", remote_side=[id])
    comment_likes = relationship("ReelCommentLike", back_populates="comment", cascade="all, delete-orphan")


class ReelCommentLike(Base):
    """Likes on Reel comments."""
    __tablename__ = "reel_comment_likes"

    id = Column(Integer, primary_key=True, index=True)
    comment_id = Column(Integer, ForeignKey("reel_comments.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    guest_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    comment = relationship("ReelComment", back_populates="comment_likes")
    user = relationship("User")



    __table_args__ = (
        UniqueConstraint('comment_id', 'user_id', name='uq_reel_comment_likes_comment_user'),
    )


class ReelSave(Base):
    """Saved/bookmarked Reels."""
    __tablename__ = "reel_saves"

    id = Column(Integer, primary_key=True, index=True)
    reel_id = Column(Integer, ForeignKey("reels.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Story(Base):
    """Ephemeral/featured visual stories for Home & Community feeds."""
    __tablename__ = "stories"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    media_url = Column(String(1000), nullable=False)
    media_type = Column(String(20), default="image")  # image, video
    caption = Column(String(500), nullable=True)
    category = Column(String(50), default="general", index=True)  # events, artists, venues, community, general
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    views_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    user = relationship("User")


    event = relationship("Event")


class PointsTransaction(Base):
    """Ledger of user points earned and redeemed."""
    __tablename__ = "points_transactions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)  # positive for earned, negative for redeemed
    tx_type = Column(String(30), default="earn", index=True)  # earn, redeem, admin_adjust
    action_key = Column(String(60), nullable=False, index=True)  # ticket_purchase, event_checkin, share_event, invite_user, redeem_discount, etc.
    title = Column(String(255), nullable=False)
    description = Column(String(500), nullable=True)
    reference_type = Column(String(50), nullable=True)
    reference_id = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    user = relationship("User")




class PointsReward(Base):
    """Redeemable rewards and ticket discounts in the Points catalog."""
    __tablename__ = "points_rewards"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(String(500), nullable=True)
    points_cost = Column(Integer, nullable=False)
    reward_type = Column(String(50), default="ticket_discount")  # ticket_discount, vip_upgrade, free_ticket, merch
    discount_amount = Column(Float, default=0.0)
    is_active = Column(Boolean, default=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CommunityBookmark(Base):
    """Bookmarked/saved community posts."""
    __tablename__ = "community_bookmarks"

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class EventInvitation(Base):
    """Invitations sent by users to friends for events (in-app or external tracked link)."""
    __tablename__ = "event_invitations"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    inviter_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    invitee_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    invitee_name = Column(String(100), nullable=True)
    invite_code = Column(String(50), unique=True, index=True)
    channel = Column(String(30), default="soundit")  # soundit, whatsapp, wechat, sms, link
    status = Column(String(30), default="pending", index=True)  # pending, accepted, ticket_purchased
    tickets_purchased_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    accepted_at = Column(DateTime(timezone=True), nullable=True)

    event = relationship("Event")
    inviter = relationship("User", foreign_keys=[inviter_id])
    invitee = relationship("User", foreign_keys=[invitee_id])


# ===========================================================================
# IMMUTABLE DOUBLE-ENTRY FINANCIAL LEDGER & CHANNEL SEPARATION MODELS
# Channel A: platform_yoopay (Sound It Yoopay gateway, 4% fee once, withdrawable)
# Channel B: direct_qr (Provider-owned QR, 0% fee, NEVER withdrawable / platform cash)
# Subscriptions: subscription_yoopay / subscription_direct (100% platform revenue)
# ===========================================================================

class FinancialTransaction(Base):
    """Canonical financial transaction record separating Yoopay platform-processed payments,
    Direct QR provider-owned payments, and Subscription payments."""
    __tablename__ = "financial_transactions"

    id = Column(Integer, primary_key=True, index=True)
    transaction_uid = Column(String(64), unique=True, nullable=False, index=True)
    idempotency_key = Column(String(128), unique=True, nullable=True, index=True)

    # Parties
    provider_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    provider_role = Column(String(30), nullable=True, index=True)  # organizer, business, artist, vendor, venue, platform
    customer_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    # Source entity linkage (reuses existing orders/tickets/bookings/subscriptions)
    source_type = Column(String(40), nullable=False, index=True)  # ticket_order, table_order, product_order, vendor_order, booking_request, order, subscription, direct_qr_record
    source_id = Column(Integer, nullable=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True, index=True)
    booking_id = Column(Integer, ForeignKey("booking_requests.id"), nullable=True, index=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=True, index=True)

    # Channel & Method Separation (CRITICAL INVARIANT)
    # platform_yoopay | direct_qr | subscription_yoopay | subscription_direct
    payment_channel = Column(String(32), nullable=False, index=True)
    payment_method = Column(String(40), nullable=False, default="yoopay")  # yoopay, wechat_qr, alipay_qr, wechat_pay, alipay, bank_transfer
    gateway_name = Column(String(30), nullable=True)  # yoopay | direct_qr | none
    gateway_reference = Column(String(128), nullable=True, index=True)

    # Monetary amounts (strictly currency-separated, 2-decimal precision)
    currency = Column(String(3), nullable=False, default="CNY", index=True)
    gross_amount = Column(Float, nullable=False)
    fee_rate = Column(Float, nullable=False, default=0.0)  # 0.04 for eligible platform_yoopay, 0.0 for direct_qr & subscriptions
    platform_fee_amount = Column(Float, nullable=False, default=0.0)  # Charged ONCE on platform_yoopay; ALWAYS 0.0 on direct_qr
    net_provider_entitlement = Column(Float, nullable=False, default=0.0)  # Payable by Sound It ONLY for platform_yoopay; ALWAYS 0.0 for direct_qr & subscriptions
    refunded_amount = Column(Float, nullable=False, default=0.0)

    # Lifecycle states (explicitly separated)
    # payment_status: initiated, pending, confirmed, settled, failed, refunded, partially_refunded, reversed, disputed
    payment_status = Column(String(30), nullable=False, default="initiated", index=True)
    # settlement_status: unsettled, pending_settlement, settled, not_applicable
    settlement_status = Column(String(30), nullable=False, default="unsettled", index=True)
    # verification_status:
    #   Yoopay: unverified, webhook_verified, reconciled, manual_verified
    #   Direct QR: recorded, provider_reported, evidence_submitted, independently_verified
    verification_status = Column(String(32), nullable=False, default="recorded", index=True)

    # Historical migration / audit classification
    classification_confidence = Column(String(40), nullable=False, default="confirmed")  # confirmed, inferred_direct_qr, inferred_platform_yoopay, ambiguous_needs_review
    needs_review = Column(Boolean, nullable=False, default=False, index=True)
    notes = Column(Text, nullable=True)
    metadata_json = Column(JSON, nullable=True)

    confirmed_at = Column(DateTime(timezone=True), nullable=True)
    settled_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    provider = relationship("User", foreign_keys=[provider_user_id])
    customer = relationship("User", foreign_keys=[customer_user_id])
    event = relationship("Event", foreign_keys=[event_id])


class FinancialLedgerEntry(Base):
    """Immutable append-only double-entry accounting journal.
    Never updated or deleted — corrections and refunds create balanced reversal entries.
    Direct QR payments NEVER post to PLATFORM_CASH_YOOPAY, PROVIDER_PAYABLE, or PLATFORM_FEE_REVENUE."""
    __tablename__ = "financial_ledger_entries"

    id = Column(Integer, primary_key=True, index=True)
    journal_id = Column(String(64), nullable=False, index=True)
    idempotency_key = Column(String(160), unique=True, nullable=True, index=True)

    transaction_id = Column(Integer, ForeignKey("financial_transactions.id"), nullable=True, index=True)
    payout_request_id = Column(Integer, ForeignKey("payout_requests.id"), nullable=True, index=True)
    refund_id = Column(Integer, ForeignKey("financial_refunds.id"), nullable=True, index=True)

    # Chart of accounts:
    #   PLATFORM_CASH_YOOPAY       (Asset: debit increases cash, credit decreases cash)
    #   PROVIDER_PAYABLE           (Liability: credit increases withdrawable balance, debit decreases)
    #   PROVIDER_PAYOUT_PENDING    (Liability: credit locks payout request, debit clears on paid/rejected)
    #   PLATFORM_FEE_REVENUE       (Revenue: credit increases 4% fee revenue, debit reverses on refund)
    #   SUBSCRIPTION_REVENUE       (Revenue: credit increases subscription revenue, debit reverses on refund)
    account_code = Column(String(50), nullable=False, index=True)
    provider_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    entry_type = Column(String(10), nullable=False)  # debit | credit
    amount = Column(Float, nullable=False)  # Always > 0
    currency = Column(String(3), nullable=False, default="CNY", index=True)

    description = Column(String(300), nullable=False)
    is_reversal = Column(Boolean, nullable=False, default=False)
    reverses_entry_id = Column(Integer, ForeignKey("financial_ledger_entries.id"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)


class FinancialRefund(Base):
    """Channel-separated refund and reversal record linked to original FinancialTransaction."""
    __tablename__ = "financial_refunds"

    id = Column(Integer, primary_key=True, index=True)
    refund_uid = Column(String(64), unique=True, nullable=False, index=True)
    idempotency_key = Column(String(128), unique=True, nullable=True, index=True)

    transaction_id = Column(Integer, ForeignKey("financial_transactions.id"), nullable=False, index=True)
    payment_channel = Column(String(32), nullable=False, index=True)
    provider_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    customer_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    currency = Column(String(3), nullable=False, default="CNY", index=True)
    refund_amount = Column(Float, nullable=False)
    fee_refunded = Column(Float, nullable=False, default=0.0)
    provider_deduction = Column(Float, nullable=False, default=0.0)

    reason = Column(Text, nullable=True)
    status = Column(String(24), nullable=False, default="completed", index=True)  # requested, approved, completed, failed
    gateway_refund_id = Column(String(128), nullable=True)
    processed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    transaction = relationship("FinancialTransaction", foreign_keys=[transaction_id])


class PayoutAuditLog(Base):
    """Immutable audit log for every payout state transition."""
    __tablename__ = "payout_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    payout_request_id = Column(Integer, ForeignKey("payout_requests.id"), nullable=False, index=True)
    from_status = Column(String(30), nullable=True)
    to_status = Column(String(30), nullable=False)
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_role = Column(String(30), nullable=True)
    amount = Column(Float, nullable=False)
    currency = Column(String(3), nullable=False, default="CNY")
    gateway_reference = Column(String(128), nullable=True)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)


class FinancialReconciliation(Base):
    """Yoopay gateway settlement reconciliation reports."""
    __tablename__ = "financial_reconciliations"

    id = Column(Integer, primary_key=True, index=True)
    reconciliation_uid = Column(String(64), unique=True, nullable=False, index=True)
    gateway = Column(String(30), nullable=False, default="yoopay")
    currency = Column(String(3), nullable=False, default="CNY")
    period_start = Column(DateTime(timezone=True), nullable=True)
    period_end = Column(DateTime(timezone=True), nullable=True)

    internal_confirmed_volume = Column(Float, nullable=False, default=0.0)
    internal_fee_total = Column(Float, nullable=False, default=0.0)
    internal_subscription_volume = Column(Float, nullable=False, default=0.0)
    gateway_reported_volume = Column(Float, nullable=False, default=0.0)
    gateway_settled_cash = Column(Float, nullable=False, default=0.0)
    discrepancy_amount = Column(Float, nullable=False, default=0.0)

    matched_count = Column(Integer, nullable=False, default=0)
    unmatched_internal_count = Column(Integer, nullable=False, default=0)
    unmatched_gateway_count = Column(Integer, nullable=False, default=0)
    ambiguous_count = Column(Integer, nullable=False, default=0)

    status = Column(String(24), nullable=False, default="matched")  # matched, discrepancy, in_review, resolved
    notes = Column(Text, nullable=True)
    details_json = Column(JSON, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)


# ============================================================================
# AUTONOMOUS ENGAGEMENT & GROWTH AGENTS (Zero-Key + Optional Pluggable LLM)
# ============================================================================

class AgentConfiguration(Base):
    """Per-agent runtime configuration managed in Admin Mission Control."""
    __tablename__ = "engagement_agent_configs"

    id = Column(Integer, primary_key=True, index=True)
    agent_key = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    is_enabled = Column(Boolean, default=True, nullable=False)
    # 'preview' creates inspectable drafts without dispatching; 'autopilot' queues & sends live
    mode = Column(String(20), default="preview", nullable=False)
    default_send_hour = Column(Integer, default=9, nullable=False)  # 09:00 local morning default
    max_per_week = Column(Integer, default=2, nullable=False)
    cooldown_days = Column(Integer, default=30, nullable=False)
    channels = Column(JSON, default=lambda: ["push", "in_app"])
    config = Column(JSON, default=dict)
    last_run_at = Column(DateTime(timezone=True), nullable=True)
    last_run_summary = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AgentMessageDraft(Base):
    """Audit trail, preview queue, and click-attribution record for every agent-drafted message."""
    __tablename__ = "engagement_agent_drafts"

    id = Column(Integer, primary_key=True, index=True)
    agent_key = Column(String(50), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    recipient_role = Column(String(30), nullable=True)
    city = Column(String(60), nullable=True, index=True)
    language = Column(String(10), default="en")

    # Deduplication & copy variety tracking
    angle_key = Column(String(80), nullable=False, index=True)
    entity_type = Column(String(40), nullable=True, index=True)  # event, artist, vendor, business, profile_coach, seasonal
    entity_id = Column(Integer, nullable=True, index=True)
    idempotency_key = Column(String(255), unique=True, nullable=True, index=True)

    # Message payload
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    action_url = Column(String(500), nullable=True)
    reasoning = Column(Text, nullable=True)  # Plain-English explanation shown in Admin Preview
    channels = Column(JSON, default=lambda: ["push", "in_app"])
    generated_by = Column(String(30), default="template_engine")  # template_engine, openai, gemini, deepseek, qwen
    payload_json = Column(JSON, nullable=True)  # Structured recommendation items (e.g. weekly_digest cards)

    # Delivery & click telemetry
    scheduled_for_utc = Column(DateTime(timezone=True), nullable=True, index=True)
    local_send_hour = Column(Integer, nullable=True)
    # draft (preview), queued, sent, opened, clicked, rejected, suppressed
    status = Column(String(24), default="draft", nullable=False, index=True)
    scheduled_notification_id = Column(Integer, ForeignKey("scheduled_notifications.id", ondelete="SET NULL"), nullable=True, index=True)
    in_app_notification_id = Column(Integer, ForeignKey("notifications.id", ondelete="SET NULL"), nullable=True, index=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    opened_at = Column(DateTime(timezone=True), nullable=True)
    clicked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User")




class UserEngagementProfile(Base):
    """Per-user learned click behaviour, optimal send hour, topic affinities, and fatigue throttling."""
    __tablename__ = "user_engagement_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    learned_send_hour = Column(Integer, nullable=True)  # None until >= 3 clicks teach a preferred hour (defaults to 9 AM)
    preferred_topics = Column(JSON, default=dict)  # e.g. {"events": 4.0, "artists": 2.5, "vendors": 1.0}
    suppressed_topics = Column(JSON, default=list)  # topics user repeatedly ignored
    total_sent = Column(Integer, default=0, nullable=False)
    total_opened = Column(Integer, default=0, nullable=False)
    total_clicked = Column(Integer, default=0, nullable=False)
    consecutive_ignored = Column(Integer, default=0, nullable=False)
    last_sent_at = Column(DateTime(timezone=True), nullable=True)
    last_clicked_at = Column(DateTime(timezone=True), nullable=True)
    throttled_until = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User")







class ExperienceSurveySubmission(Base):
    """2026 Experience – Your Voice, Our Future attendee feedback submissions."""
    __tablename__ = "experience_survey_submissions"

    id = Column(Integer, primary_key=True, index=True)
    survey_key = Column(String(50), default="2026_experience", nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    respondent_email = Column(String(255), nullable=True)
    source_channel = Column(String(30), default="web", nullable=False)  # page, popup, app, web
    language = Column(String(10), default="en", nullable=False)

    # Section 1 - About You
    q1_discovery = Column(String(100), nullable=True)
    q2_attendance_count = Column(String(100), nullable=True)
    q3_primary_city = Column(String(120), nullable=True)
    q3_city_other = Column(String(160), nullable=True)

    # Section 2 - Our Events
    q4_events_attended = Column(JSON, default=list)
    q5_overall_rating = Column(Integer, nullable=True)
    q6_aspect_ratings = Column(JSON, default=dict)
    q7_favourite_event = Column(String(100), nullable=True)
    q7_favourite_reason = Column(Text, nullable=True)
    q8_enjoy_most = Column(JSON, default=list)

    # Section 3 - Your Honest Opinion
    q9_does_well = Column(Text, nullable=True)
    q10_needs_improvement = Column(Text, nullable=True)
    q11_had_disappointing = Column(String(16), nullable=True)
    q11_disappointing_details = Column(Text, nullable=True)
    q12_nps_score = Column(Integer, nullable=True)

    # Section 4 - Looking Ahead to 2027
    q13_more_in_2027 = Column(JSON, default=list)
    q14_desired_artists = Column(Text, nullable=True)
    q15_attend_more_often = Column(Text, nullable=True)
    q16_official_community = Column(String(16), nullable=True)

    # Section 5 - One Last Thing
    q17_one_change = Column(Text, nullable=True)
    q18_additional_comments = Column(Text, nullable=True)

    user_agent = Column(String(400), nullable=True)
    ip_hash = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    user = relationship("User")


class PayPalTransaction(Base):
    """Server-authoritative PayPal / International Card payment tracking & idempotency ledger."""
    __tablename__ = "paypal_transactions"

    id = Column(Integer, primary_key=True, index=True)
    paypal_order_id = Column(String(64), unique=True, nullable=False, index=True)
    capture_id = Column(String(64), unique=True, nullable=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    entity_type = Column(String(40), nullable=False, index=True)  # subscription, ticket_order, table_order, booking_request
    entity_id = Column(Integer, nullable=True, index=True)
    cny_amount = Column(Float, nullable=False)
    currency = Column(String(10), nullable=False, default="USD")
    usd_amount = Column(String(20), nullable=False)  # Exact string amount e.g. "28.00"
    status = Column(String(30), nullable=False, default="CREATED", index=True)  # CREATED, COMPLETED, FAILED, REFUNDED
    payment_source = Column(String(40), nullable=True)  # card, paypal
    payer_email = Column(String(255), nullable=True)
    payer_name = Column(String(200), nullable=True)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    captured_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User")
