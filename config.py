from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # App
    APP_NAME: str = "Sound It API"
    DEBUG: bool = False
    SECRET_KEY: str = ""  # Must be set via environment variable in production
    BASE_URL: str = "https://sounditent.com"
    CN_BASE_URL: str = "https://sounditent.cn"  # China domain
    
    # Database
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/soundit"
    
    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"
    
    # JWT
    JWT_SECRET: str = ""  # Must be set via environment variable in production
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_HOURS: int = 24
    
    # Password reset token signing (falls back to JWT_SECRET if empty)
    RESET_TOKEN_SECRET: str = ""
    
    # OTP
    OTP_EXPIRATION_MINUTES: int = 5
    
    # Twilio (SMS)
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_PHONE_NUMBER: str = ""  # Your Twilio phone number
    TWILIO_VERIFY_SERVICE_SID: str = ""  # Twilio Verify Service SID
    
    # Google OAuth
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "https://sounditent.com/auth/google/callback"
    
    # SMTP (Email)
    SMTP_HOST: str = "smtp.hostinger.com"
    SMTP_PORT: int = 465
    SMTP_USER: str = ""  # e.g., otp@sounditent.com
    SMTP_PASS: str = ""  # Email password
    SMTP_FROM: str = ""  # e.g., "Sound It <otp@sounditent.com>"
    
    # Stripe
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""

    # PayPal (International Cards: Visa, Mastercard, Amex + PayPal Wallet)
    PAYPAL_CLIENT_ID: str = ""
    PAYPAL_CLIENT_SECRET: str = ""
    PAYPAL_MODE: str = "live"  # live | sandbox
    PAYPAL_WEBHOOK_ID: str = ""
    PAYPAL_CURRENCY: str = "USD"
    PAYPAL_CNY_TO_USD_RATE: float = 0.14
    PAYPAL_INTERNATIONAL_TICKET_SURCHARGE_RATE: float = 0.03  # 3% addition on ticket sale price
    
    # Yoopay - Payment Link Configuration
    # Your Yoopay payment link: https://yoopay.cn/tc/603316601
    YOOPAY_PAYMENT_URL: str = "https://yoopay.cn/tc/603316601"
    YOOPAY_SELLER_EMAIL: str = ""  # Your Yoopay seller email
    YOOPAY_API_KEY: str = ""  # Optional: for API verification
    YOOPAY_COMPANY_ID: str = "603316601"  # Extracted from your payment URL
    # Shared secret used to verify inbound Yoopay webhooks/callbacks (HMAC-SHA256).
    # When empty, Yoopay notifications are rejected (fail closed) instead of
    # trusting unauthenticated client input.
    YOOPAY_WEBHOOK_SECRET: str = ""
    
    # WeChat
    WECHAT_APP_ID: str = ""
    WECHAT_APP_SECRET: str = ""
    WECHAT_MCH_ID: str = ""
    WECHAT_API_KEY: str = ""
    
    # AWS S3 (for file uploads)
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_S3_BUCKET: str = "sound-it-uploads"
    AWS_REGION: str = "us-east-1"
    
    # Alibaba Cloud (SMS / API Gateway)
    ALIBABA_APP_KEY: str = ""
    ALIBABA_APP_SECRET: str = ""
    ALIBABA_APP_CODE: str = ""
    ALIBABA_SMS_SIGN_NAME: str = "SoundIt"  # SMS signature name registered in Alibaba Cloud
    ALIBABA_SMS_TEMPLATE_CODE: str = ""  # OTP template code
    ALIBABA_SMS_ENABLED: bool = False  # Toggle to use Alibaba Cloud instead of Twilio
    ALIBABA_MARKETPLACE_ENDPOINT: str = "https://kzsms.market.alicloudapi.com/api/sms/send"  # Marketplace SMS endpoint
    
    # Alibaba Cloud SMS Template Codes (register each template in Alibaba Cloud console)
    ALIBABA_SMS_TEMPLATE_CODE_TICKET_APPROVED: str = ""   # e.g. SMS_12345678
    ALIBABA_SMS_TEMPLATE_CODE_TICKET_REJECTED: str = ""   # e.g. SMS_12345679
    ALIBABA_SMS_TEMPLATE_CODE_WELCOME: str = ""           # e.g. SMS_12345680
    ALIBABA_SMS_TEMPLATE_CODE_EVENT_REMINDER: str = ""    # e.g. SMS_12345681
    
    # VAPID Keys for Web Push Notifications
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_CLAIM_EMAIL: str = "admin@sounditent.com"
    # Optional APNs token-auth credentials for native iOS push delivery.
    APNS_KEY_ID: str = ""
    APNS_TEAM_ID: str = ""
    APNS_BUNDLE_ID: str = "app.sounditent.com"
    APNS_AUTH_KEY: str = ""
    APNS_USE_SANDBOX: bool = False

    # Optional FCM credentials for native Android push delivery (HTTP v1 service account JSON or legacy key).
    FCM_PROJECT_ID: str = ""
    FCM_SERVICE_ACCOUNT_JSON: str = ""
    FCM_SERVER_KEY: str = ""
    
    # SIA — Sound It Assistant & Autonomous Engagement Agents (optional pluggable LLM enhancement)
    SIA_ENABLED: bool = True
    SIA_MAX_UPLOAD_SIZE: int = 10_485_760  # 10 MB
    AI_COPYWRITER_ENABLED: bool = True  # Uses LLM if any key below is configured, else zero-key smart template engine
    OPENAI_API_KEY: str = ""  # Optional: enables GPT fallback for complex extractions & agent copy
    OPENAI_MODEL: str = "gpt-4o-mini"  # Cost-effective model for extraction/chat
    GEMINI_API_KEY: str = ""  # Optional: Google Gemini free/paid tier for agent copy
    GEMINI_MODEL: str = "gemini-2.5-flash"
    DEEPSEEK_API_KEY: str = ""  # Optional: China-friendly DeepSeek API
    DEEPSEEK_MODEL: str = "deepseek-chat"
    QWEN_API_KEY: str = ""  # Optional: Alibaba Cloud DashScope (Qwen) API
    QWEN_MODEL: str = "qwen-turbo"
    
    # Logging & Monitoring
    LOG_LEVEL: str = "INFO"
    LOG_FILE: str = "logs/app.log"
    SENTRY_DSN: str = ""  # Optional: Sentry error tracking
    ERROR_WEBHOOK_URL: str = ""  # Optional: webhook for critical alerts
    TRUSTED_PROXIES: str = ""  # Comma-separated list of trusted proxy IPs
    TRUSTED_PROXY_COUNT: int = 1  # Number of trusted proxies in front of the app
    

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
