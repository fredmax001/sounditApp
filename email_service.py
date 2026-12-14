"""
Email service module using SMTP SSL for transactional emails.
If SMTP is not configured, emails are logged to console (dev mode).
"""
import base64
import hashlib
import hmac
import io
import logging
import re
import smtplib
import ssl
import urllib.parse
import zipfile
from email import encoders
from email.mime.base import MIMEBase
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Any, Dict, List, Optional
from config import get_settings

logger = logging.getLogger(__name__)


# ─────────────────────────── Email Deliverability Filter ───────────────────────────

BLOCKED_EMAIL_DOMAINS = {
    # Test & dummy domains
    "test.com", "example.com", "example.org", "example.net",
    "sample.com", "dummy.com", "dummy.org", "fake.com", "fakemail.com",
    "testing.com", "test.org", "test.net", "none.com", "null.com",
    "invalid.com", "localhost.com",
    # Throwaway / disposable email services
    "mailinator.com", "tempmail.com", "10minutemail.com", "guerrillamail.com",
    "sharklasers.com", "throwawaymail.com", "yopmail.com", "trashmail.com",
    "getairmail.com", "dispostable.com", "temp-mail.org", "fakeinbox.com"
}

RESERVED_TLDS = {
    "test", "example", "invalid", "localhost", "local", "internal",
    "onion", "arpa", "dummy", "null"
}

BLOCKED_EXACT_EMAILS = {
    "c@test.com", "test@test.com", "admin@test.com", "user@test.com",
    "a@a.com", "me@test.com", "root@localhost"
}

EMAIL_REGEX = re.compile(
    r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$"
)


def is_deliverable_email(email: Optional[str]) -> bool:
    """
    Validate if an email address is syntactically valid and deliverable
    (not a dummy, reserved, test, or invalid domain).
    """
    if not email or not isinstance(email, str):
        return False

    email_clean = email.strip().lower()
    if len(email_clean) < 5 or len(email_clean) > 254:
        return False

    if email_clean in BLOCKED_EXACT_EMAILS:
        return False

    if not EMAIL_REGEX.match(email_clean):
        return False

    parts = email_clean.split("@")
    if len(parts) != 2:
        return False

    local_part, domain = parts

    # Check local part constraints
    if not local_part or local_part.startswith(".") or local_part.endswith(".") or ".." in local_part:
        return False

    # Check domain constraints
    if not domain or "." not in domain or domain.startswith(".") or domain.endswith(".") or ".." in domain:
        return False

    # Check if domain or TLD is blocked
    if domain in BLOCKED_EMAIL_DOMAINS:
        return False

    domain_parts = domain.split(".")
    tld = domain_parts[-1]

    # TLD must be at least 2 chars and purely alpha
    if len(tld) < 2 or not tld.isalpha():
        return False

    if tld in RESERVED_TLDS:
        return False

    # Check if any parent domain is in blocked domains (e.g. sub.test.com)
    for i in range(len(domain_parts) - 1):
        sub = ".".join(domain_parts[i:])
        if sub in BLOCKED_EMAIL_DOMAINS:
            return False

    return True


# ─────────────────────────── Unsubscribe Helpers (RFC 8058 + HMAC) ───────────────────────────

CRITICAL_TRANSACTIONAL_KEYWORDS = (
    "verification code",
    "verify your email",
    "otp",
    "reset your",
    "password reset",
    "password was changed",
    "account has been deleted",
    "two-factor",
    "security alert",
    "ticket confirmed",
    "your tickets for",
    "qr ticket",
    "order receipt",
    "payment receipt",
    "payment confirmed",
    "invited to join sound it as",
)


def _get_unsubscribe_secret() -> str:
    settings = get_settings()
    return (getattr(settings, "JWT_SECRET", None) or getattr(settings, "RESET_TOKEN_SECRET", None) or "soundit-unsub-secret").strip()


def generate_unsubscribe_token(email: str, scope: str = "all") -> str:
    """Generate a stateless, tamper-proof HMAC-SHA256 unsubscribe token for an email + scope."""
    clean_email = (email or "").strip().lower()
    clean_scope = (scope or "all").strip().lower()
    secret = _get_unsubscribe_secret().encode("utf-8")
    payload = f"soundit-unsub:{clean_email}:{clean_scope}".encode("utf-8")
    return hmac.new(secret, payload, hashlib.sha256).hexdigest()[:40]


def verify_unsubscribe_token(email: str, token: Optional[str], scope: str = "all") -> bool:
    """Verify an HMAC-SHA256 unsubscribe token for the given email."""
    if not email or not token:
        return False
    clean_email = email.strip().lower()
    clean_token = token.strip()
    clean_scope = (scope or "all").strip().lower()
    # Accept tokens minted for the requested scope or any valid canonical scope for that email
    for candidate_scope in {clean_scope, "all", "marketing", "newsletter"}:
        expected = generate_unsubscribe_token(clean_email, candidate_scope)
        if hmac.compare_digest(expected, clean_token):
            return True
    return False


def build_unsubscribe_url(to_email: str, scope: str = "all") -> str:
    """Build the browser-facing branded unsubscribe URL embedded in email footers."""
    clean_email = (to_email or "").strip().lower()
    clean_scope = (scope or "all").strip().lower()
    token = generate_unsubscribe_token(clean_email, clean_scope)
    qs = urllib.parse.urlencode({"email": clean_email, "token": token, "scope": clean_scope})
    return f"https://sounditent.com/unsubscribe?{qs}"


def build_one_click_unsubscribe_api_url(to_email: str, scope: str = "all") -> str:
    """Build the RFC 8058 one-click POST API URL for List-Unsubscribe headers."""
    clean_email = (to_email or "").strip().lower()
    clean_scope = (scope or "all").strip().lower()
    token = generate_unsubscribe_token(clean_email, clean_scope)
    qs = urllib.parse.urlencode({"email": clean_email, "token": token, "scope": clean_scope})
    return f"https://sounditent.com/api/v1/notifications/unsubscribe?{qs}"


def _is_critical_transactional_subject(subject: str) -> bool:
    subj = (subject or "").strip().lower()
    return any(kw in subj for kw in CRITICAL_TRANSACTIONAL_KEYWORDS)


def _is_email_unsubscribed(to_email: str, is_marketing: bool = False) -> bool:
    """Check if the recipient has opted out of non-critical / marketing emails."""
    clean_email = (to_email or "").strip().lower()
    if not clean_email:
        return False
    db = None
    try:
        from sqlalchemy import func
        from database import SessionLocal
        from models import User, NotificationPreference, NewsletterSubscriber

        db = SessionLocal()
        user = db.query(User).filter(func.lower(User.email) == clean_email).first()
        if user:
            pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == user.id).first()
            if pref:
                if pref.email_enabled is False:
                    return True
                if is_marketing and pref.marketing is False:
                    # Respect explicit opt-out when newsletter subscriber record also indicates unsubscribed
                    sub = db.query(NewsletterSubscriber).filter(
                        func.lower(NewsletterSubscriber.email) == clean_email
                    ).first()
                    if sub and sub.is_active is False and sub.unsubscribed_at is not None:
                        return True

        # For marketing / broadcast / newsletter emails, also honor NewsletterSubscriber opt-out (covers guests & users)
        if is_marketing:
            sub = db.query(NewsletterSubscriber).filter(
                func.lower(NewsletterSubscriber.email) == clean_email
            ).first()
            if sub and sub.is_active is False and sub.unsubscribed_at is not None:
                return True
        return False
    except Exception as e:
        logger.debug(f"Unsubscribe status check skipped due to error: {e}")
        return False
    finally:
        if db is not None:
            try:
                db.close()
            except Exception:
                pass


def _inject_unsubscribe_footer(
    body: str,
    html_body: Optional[str],
    to_email: str,
    scope: str = "all",
) -> tuple:
    """Ensure both plain-text and HTML emails include a clear, working unsubscribe link."""
    unsub_url = build_unsubscribe_url(to_email, scope=scope)
    prefs_url = "https://sounditent.com/settings/notifications"

    # Plain-text footer
    updated_body = body or ""
    if "sounditent.com/unsubscribe" not in updated_body and "/unsubscribe?" not in updated_body:
        updated_body = (
            f"{updated_body.rstrip()}\n\n"
            f"---\n"
            f"Don't want to receive these emails? Unsubscribe: {unsub_url}\n"
            f"Manage email preferences: {prefs_url}"
        )

    # HTML footer
    updated_html = html_body
    if updated_html and "sounditent.com/unsubscribe" not in updated_html:
        unsub_html = (
            f'<p style="margin-top: 12px; font-size: 11px; color: #71717a;">'
            f'Don\'t want these emails? '
            f'<a href="{unsub_url}" style="color: #71717a; text-decoration: underline; font-weight: 600;">Unsubscribe</a>'
            f' &nbsp;&middot;&nbsp; '
            f'<a href="{prefs_url}" style="color: #71717a; text-decoration: underline;">Manage Preferences</a>'
            f'</p>'
        )
        # Insert inside the standard _email_wrapper footer if present, otherwise before </body>
        footer_marker = "© 2026 Sound It. All rights reserved.</p>"
        if footer_marker in updated_html:
            updated_html = updated_html.replace(footer_marker, f"{footer_marker}\n                {unsub_html}", 1)
        elif "</body>" in updated_html.lower():
            idx = updated_html.lower().rfind("</body>")
            fallback_block = f'<div style="text-align:center;padding:16px;font-family:sans-serif;">{unsub_html}</div>'
            updated_html = updated_html[:idx] + fallback_block + updated_html[idx:]
        else:
            updated_html = f"{updated_html}\n{unsub_html}"

    return updated_body, updated_html


# ─────────────────────────── Core Transport ───────────────────────────

def _smtp_send(
    to_email: str,
    subject: str,
    body: str,
    html_body: Optional[str] = None,
    from_email: Optional[str] = None,
    attachments: Optional[List[tuple]] = None,
    is_marketing: bool = False,
    include_unsubscribe: Optional[bool] = None,
    bypass_unsubscribe: bool = False,
    unsubscribe_scope: Optional[str] = None,
) -> bool:
    """Send email via SMTP SSL (Hostinger/any provider).
    attachments: list of (filename, bytes, mimetype) tuples
    """
    if not is_deliverable_email(to_email):
        logger.warning(f"[EMAIL SKIPPED] Non-deliverable or dummy email blocked: '{to_email}'")
        return False

    is_critical = bypass_unsubscribe or _is_critical_transactional_subject(subject)
    effective_marketing = is_marketing or (
        not is_critical
        and any(w in subject.lower() for w in ["update", "announcement", "newsletter", "broadcast", "featured", "digest", "insider"])
    )

    # Enforce user unsubscribe preference for all non-critical emails
    if not is_critical and _is_email_unsubscribed(to_email, is_marketing=effective_marketing):
        logger.info(f"[EMAIL SKIPPED] Recipient '{to_email}' has unsubscribed (subject='{subject}')")
        return False

    settings = get_settings()
    if not settings.SMTP_USER or not settings.SMTP_PASS:
        return False

    sender_addr = from_email or settings.SMTP_FROM or settings.SMTP_USER
    sender_formatted = f"Sound It <{sender_addr}>" if "<" not in sender_addr else sender_addr

    should_add_unsub = include_unsubscribe if include_unsubscribe is not None else (not is_critical)
    scope = unsubscribe_scope or ("marketing" if effective_marketing else "all")

    if should_add_unsub:
        body, html_body = _inject_unsubscribe_footer(body, html_body, to_email, scope=scope)

    try:
        msg = MIMEMultipart("mixed")
        msg["Subject"] = subject
        msg["From"] = sender_formatted
        msg["To"] = to_email

        # One-click unsubscribe headers per RFC 8058 for all non-critical emails
        if should_add_unsub:
            encoded_email = urllib.parse.quote(to_email.strip().lower())
            unsub_api_url = build_one_click_unsubscribe_api_url(to_email, scope=scope)
            unsub_mailto = f"<mailto:support@sounditent.com?subject=unsubscribe%20{encoded_email}>"
            msg["List-Unsubscribe"] = f"<{unsub_api_url}>, {unsub_mailto}"
            msg["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"

        # Body part
        body_part = MIMEMultipart("alternative")
        body_part.attach(MIMEText(body, "plain", "utf-8"))
        if html_body:
            body_part.attach(MIMEText(html_body, "html", "utf-8"))
        msg.attach(body_part)

        # Attachments
        if attachments:
            for filename, file_bytes, mimetype in attachments:
                maintype, subtype = mimetype.split("/", 1) if "/" in mimetype else ("application", "octet-stream")
                part = MIMEBase(maintype, subtype)
                part.set_payload(file_bytes)
                encoders.encode_base64(part)
                part.add_header("Content-Disposition", f"attachment; filename=\"{filename}\"")
                msg.attach(part)

        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, context=context, timeout=30) as server:
            server.login(settings.SMTP_USER, settings.SMTP_PASS)
            envelope_from = settings.SMTP_USER
            server.sendmail(envelope_from, [to_email], msg.as_string())

        logger.info(f"[SMTP EMAIL SENT] To: {to_email}, Subject: {subject}, Attachments: {len(attachments or [])}")
        return True
    except Exception as e:
        logger.error(f"SMTP send failed: {e}")
        return False


def _console_log(to_email: str, subject: str, body: str):
    """Dev fallback: log email to console."""
    logger.info(f"[EMAIL LOG, DEV MODE] To: {to_email} | Subject: {subject}")
    logger.info(f"Body preview: {body[:200]}...")


# ─────────────────────────── Public API ───────────────────────────

def send_email(
    to_email: str,
    subject: str,
    body: str = "",
    html_body: Optional[str] = None,
    from_email: Optional[str] = None,
    attachments: Optional[List[tuple]] = None,
    html_content: Optional[str] = None,
    is_marketing: bool = False,
    include_unsubscribe: Optional[bool] = None,
    bypass_unsubscribe: bool = False,
    unsubscribe_scope: Optional[str] = None,
    **kwargs
) -> bool:
    """
    Send an email via SMTP SSL → console log fallback.
    At least one of body, html_body or html_content must be provided.
    attachments: list of (filename, bytes, mimetype) tuples
    """
    if html_content and not html_body:
        html_body = html_content
    if not is_deliverable_email(to_email):
        logger.warning(f"[EMAIL SKIPPED] Email address '{to_email}' is not deliverable or blocked.")
        return False

    # Send via SMTP SSL
    if _smtp_send(
        to_email,
        subject,
        body,
        html_body,
        from_email,
        attachments,
        is_marketing=is_marketing,
        include_unsubscribe=include_unsubscribe,
        bypass_unsubscribe=bypass_unsubscribe,
        unsubscribe_scope=unsubscribe_scope,
    ):
        return True

    # Dev fallback
    _console_log(to_email, subject, body or html_body or "")
    return False


# ─────────────────────────── Template Helpers ───────────────────────────

def _email_wrapper(title: str, content_html: str) -> str:
    """Standard HTML email wrapper, modern, dark-mode-proof Sound It branding.
    
    Includes dark-mode resilient meta tags, high-contrast brand lockup,
    and fallback styles for iOS Mail, Gmail, and Outlook.
    """
    logo_url = "https://sounditent.com/brand-logo-dark.png"
    favicon_url = "https://sounditent.com/apple-touch-icon.png"
    return f"""<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <title>{title}</title>
    <link rel="icon" type="image/png" href="{favicon_url}" />
    <link rel="apple-touch-icon" href="{favicon_url}" />
    <style>
        :root {{
            color-scheme: light dark;
            supported-color-schemes: light dark;
        }}
        body {{
            margin: 0;
            padding: 0;
            background-color: #f4f4f5;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            -webkit-font-smoothing: antialiased;
        }}
        .wrapper {{
            width: 100%;
            background-color: #f4f4f5;
            padding: 32px 12px;
        }}
        .container {{
            max-width: 580px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 16px;
            overflow: hidden;
            border: 1px solid #e4e4e7;
            box-shadow: 0 10px 35px rgba(0, 0, 0, 0.08);
        }}
        .top-accent {{
            height: 4px;
            background: linear-gradient(90deg, #d3da0c 0%, #a8ad0a 100%);
        }}
        .header {{
            background-color: #020b00 !important;
            padding: 26px 20px;
            text-align: center;
        }}
        .header img {{
            height: 44px;
            max-height: 44px;
            width: auto;
            display: inline-block;
            vertical-align: middle;
        }}
        .brand-subtitle {{
            color: #d3da0c !important;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 2.5px;
            margin-top: 10px;
        }}
        .content {{
            padding: 36px 28px;
            color: #27272a;
            font-size: 15px;
            line-height: 1.65;
        }}
        .content p {{
            margin: 0 0 18px 0;
        }}
        .content strong {{
            color: #111111;
        }}
        .content a {{
            color: #8a9000;
            text-decoration: underline;
        }}
        .cta {{
            display: inline-block;
            margin: 20px 0;
            padding: 14px 32px;
            background-color: #d3da0c !important;
            color: #000000 !important;
            text-decoration: none !important;
            border-radius: 12px;
            font-weight: 800;
            font-size: 15px;
            letter-spacing: 0.3px;
            box-shadow: 0 4px 15px rgba(211, 218, 12, 0.35);
        }}
        .card-box {{
            background-color: #fafafa;
            border: 1px solid #e4e4e7;
            border-radius: 12px;
            padding: 20px;
            margin: 20px 0;
        }}
        .qr-box {{
            background-color: #ffffff;
            border: 1px solid #e4e4e7;
            padding: 20px;
            border-radius: 14px;
            text-align: center;
            margin: 24px 0;
            display: inline-block;
        }}
        .qr-box img {{
            max-width: 220px;
            height: auto;
            display: block;
        }}
        .code {{
            font-family: 'SF Mono', Consolas, Monaco, monospace;
            font-size: 32px;
            font-weight: 800;
            letter-spacing: 6px;
            color: #111111;
            background-color: #f4f4f5;
            padding: 14px 28px;
            border-radius: 10px;
            border: 1px solid #e4e4e7;
            display: inline-block;
            margin: 16px 0;
        }}
        .footer {{
            padding: 28px 32px;
            text-align: center;
            color: #71717a;
            font-size: 12px;
            background-color: #fafafa;
            border-top: 1px solid #e4e4e7;
            line-height: 1.6;
        }}
        .footer p {{
            margin: 4px 0;
        }}
        .footer a {{
            color: #71717a;
            text-decoration: underline;
        }}

        /* Dark Mode Overrides for Mail Clients */
        @media (prefers-color-scheme: dark) {{
            body, .wrapper {{
                background-color: #0c0f0a !important;
            }}
            .container {{
                background-color: #171b14 !important;
                border-color: #262c20 !important;
                box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5) !important;
            }}
            .header {{
                background-color: #020b00 !important;
            }}
            .content {{
                color: #e4e4e7 !important;
            }}
            .content strong {{
                color: #ffffff !important;
            }}
            .card-box {{
                background-color: #1f251a !important;
                border-color: #2e3727 !important;
                color: #e4e4e7 !important;
            }}
            .footer {{
                background-color: #121510 !important;
                border-color: #262c20 !important;
                color: #a1a1aa !important;
            }}
            .footer p {{
                color: #a1a1aa !important;
            }}
            .footer a {{
                color: #d3da0c !important;
            }}
        }}
    </style>
</head>
<body>
    <div class="wrapper">
        <div class="container">
            <div class="top-accent"></div>
            <div class="header" style="background-color: #020b00 !important; padding: 26px 20px; text-align: center;">
                <a href="https://sounditent.com" target="_blank" style="text-decoration: none; display: inline-block;">
                    <img src="{logo_url}" alt="Sound It" width="160" style="display: block; width: 160px; max-width: 160px; height: auto; margin: 0 auto; border: 0;" />
                </a>
                <div class="brand-subtitle" style="color: #d3da0c !important; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 2.5px; margin-top: 10px;">
                    Entertainment &amp; Event Platform
                </div>
            </div>
            <div class="content">
                {content_html}
            </div>
            <div class="footer">
                <p style="font-weight: 700; color: #52525b;">Sound It China - Your Nightlife &amp; Event Connection</p>
                <p>Need assistance? Contact us at <a href="mailto:support@sounditent.com">support@sounditent.com</a></p>
                <p style="margin-top: 12px; color: #a1a1aa;">© 2026 Sound It. All rights reserved.</p>
            </div>
        </div>
    </div>
</body>
</html>"""



# ─── Welcome Email ───

def _welcome_bullet_rows(items: List[str]) -> str:
    rows = []
    for item in items:
        rows.append(
            f"""<tr>
                <td valign="top" width="18" style="padding:4px 0; color:#D4E600; font-size:16px; font-weight:800; line-height:1.4;">&#8226;</td>
                <td valign="top" style="padding:4px 0; color:#D4DDD4; font-size:14px; line-height:1.55;">{item}</td>
            </tr>"""
        )
    return "\n".join(rows)


def _welcome_dark_email_shell(title: str, content_tables_html: str) -> str:
    """Strict dark-mode resilient HTML email shell (#060D06 canvas, #0D160D cards, #D4E600 accents)."""
    logo_url = "https://sounditent.com/brand-logo-dark.png"
    favicon_url = "https://sounditent.com/apple-touch-icon.png"
    return f"""<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="dark">
    <meta name="supported-color-schemes" content="dark">
    <title>{title}</title>
    <link rel="icon" type="image/png" href="{favicon_url}" />
    <link rel="apple-touch-icon" href="{favicon_url}" />
    <style>
        :root {{
            color-scheme: dark;
            supported-color-schemes: dark;
        }}
        body, table, td, div, p, li, h1, h2, h3 {{
            -webkit-text-size-adjust: 100%;
            -ms-text-size-adjust: 100%;
        }}
        body {{
            margin: 0 !important;
            padding: 0 !important;
            background-color: #060D06 !important;
            color: #D4DDD4 !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        }}
    </style>
</head>
<body bgcolor="#060D06" style="margin:0; padding:0; background-color:#060D06; color:#D4DDD4; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#060D06" style="background-color:#060D06; width:100%; margin:0; padding:28px 12px;">
        <tr>
            <td align="center" bgcolor="#060D06" style="background-color:#060D06;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:580px; width:100%; margin:0 auto;">
                    <!-- Top Brand Header -->
                    <tr>
                        <td align="center" bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:24px 20px; text-align:center;">
                            <a href="https://sounditent.com" target="_blank" style="text-decoration:none; display:inline-block;">
                                <img src="{logo_url}" alt="Sound It" width="150" style="display:block; width:150px; max-width:150px; height:auto; margin:0 auto; border:0;" />
                            </a>
                            <div style="color:#D4E600; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:2px; margin-top:10px;">
                                Your Gateway to Entertainment in China
                            </div>
                        </td>
                    </tr>
                    <tr><td height="14" style="font-size:0; line-height:0;">&nbsp;</td></tr>
                    {content_tables_html}
                    <!-- Footer -->
                    <tr>
                        <td align="center" bgcolor="#060D06" style="background-color:#060D06; padding:22px 16px 8px; text-align:center; color:#9AA89A; font-size:12px; line-height:1.6;">
                            <p style="margin:0 0 6px; font-weight:700; color:#D4DDD4;">Sound It Entertainment &mdash; China's Nightlife &amp; Event Platform</p>
                            <p style="margin:0 0 6px; color:#9AA89A;">Need assistance? Contact <a href="mailto:support@sounditent.com" style="color:#D4E600; text-decoration:underline;">support@sounditent.com</a></p>
                            <p style="margin:8px 0 0; color:#9AA89A;">&copy; 2026 Sound It. All rights reserved.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>"""


def _welcome_pwa_install_card_html() -> str:
    return """<tr><td height="14" style="font-size:0; line-height:0;">&nbsp;</td></tr>
    <tr>
        <td bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:24px;">
            <h3 style="margin:0 0 8px; color:#FFFFFF; font-size:16px; font-weight:700;">Get the full app experience on your phone</h3>
            <p style="margin:0 0 16px; color:#D4DDD4; font-size:14px; line-height:1.55;">Add <a href="https://app.sounditent.com" style="color:#D4E600; text-decoration:underline; font-weight:600;">app.sounditent.com</a> directly to your home screen for instant QR tickets, live recaps, and notifications:</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                    <td bgcolor="#060D06" style="background-color:#060D06; border:1px solid #1E2E1E; border-radius:12px; padding:14px 16px;">
                        <p style="margin:0 0 6px; color:#FFFFFF; font-size:14px; font-weight:700;">On iPhone (Safari):</p>
                        <p style="margin:0; color:#D4DDD4; font-size:13.5px; line-height:1.6;">
                            1. Open <span style="color:#D4E600;">app.sounditent.com</span> in Safari<br>
                            2. Tap the Share button<br>
                            3. Select &ldquo;Add to Home Screen&rdquo;
                        </p>
                    </td>
                </tr>
                <tr><td height="10" style="font-size:0; line-height:0;">&nbsp;</td></tr>
                <tr>
                    <td bgcolor="#060D06" style="background-color:#060D06; border:1px solid #1E2E1E; border-radius:12px; padding:14px 16px;">
                        <p style="margin:0 0 6px; color:#FFFFFF; font-size:14px; font-weight:700;">On Android (Chrome):</p>
                        <p style="margin:0; color:#D4DDD4; font-size:13.5px; line-height:1.6;">
                            1. Open <span style="color:#D4E600;">app.sounditent.com</span> in Chrome<br>
                            2. Tap the 3-dot menu<br>
                            3. Select &ldquo;Add to Home Screen&rdquo;
                        </p>
                    </td>
                </tr>
            </table>
        </td>
    </tr>"""


def send_welcome_email(to_email: str, first_name: str = "") -> bool:
    """Welcome email for regular users (sent immediately on registration)."""
    import html as _html
    raw_name = (first_name or "there").strip() or "there"
    safe_name = _html.escape(raw_name)
    subject = "Welcome to Sound It 🎉"
    body = f"""Hi {raw_name},

Welcome to Sound It 🎉

We're excited to have you on the platform.

You can:
• Discover events across China
• Buy tickets seamlessly
• View your QR tickets
• Access event information & lineups
• Receive updates and notifications
• Scan into events quickly

Get the full app experience on your phone at app.sounditent.com:

On iPhone (Safari):
1. Open app.sounditent.com in Safari
2. Tap the Share button
3. Select "Add to Home Screen"

On Android (Chrome):
1. Open app.sounditent.com in Chrome
2. Tap the 3-dot menu
3. Select "Add to Home Screen"

Explore Upcoming Events: https://sounditent.com/events

Thank you for joining Sound It.
- Sound It Team"""

    bullets = _welcome_bullet_rows([
        "Discover curated events, parties, and festivals across China",
        "Buy tickets and manage bookings effortlessly",
        "Access instant QR tickets &amp; venue directions",
        "Watch event recaps, reels, and connect with artists",
        "Receive live updates, drops, and VIP invitations",
    ])
    content_html = f"""
    <tr>
        <td bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:28px 24px;">
            <p style="margin:0 0 8px; color:#D4E600; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1.2px;">Member Access</p>
            <h1 style="margin:0 0 14px; color:#FFFFFF; font-size:24px; font-weight:800; line-height:1.25;">Welcome to Sound It, {safe_name} 🎉</h1>
            <p style="margin:0 0 18px; color:#D4DDD4; font-size:15px; line-height:1.6;">
                We're excited to have you on China's premier nightlife, music, and event discovery platform. Here's what's waiting for you:
            </p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px;">
                {bullets}
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                    <td align="center" bgcolor="#D4E600" style="background-color:#D4E600; border-radius:999px;">
                        <a href="https://sounditent.com/events" target="_blank" style="display:inline-block; padding:14px 28px; color:#060D06; font-size:15px; font-weight:800; text-decoration:none; border-radius:999px;">Explore Upcoming Events &rarr;</a>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
    {_welcome_pwa_install_card_html()}
    """
    html = _welcome_dark_email_shell(subject, content_html)
    return send_email(to_email, subject, body, html)


def send_business_welcome_email(to_email: str, first_name: str = "") -> bool:
    """Welcome email for business/organizer accounts (sent after admin approval)."""
    import html as _html
    raw_name = (first_name or "there").strip() or "there"
    safe_name = _html.escape(raw_name)
    subject = "Your Organizer Account is Approved, Welcome to Sound It!"
    body = f"""Hi {raw_name},

Welcome to Sound It 🎉

We're excited to have you on the platform.

ORGANIZERS
For organizers, we highly recommend using a laptop or desktop during setup and event creation.

Desktop gives you full access to:
• Event creation tools
• Ticket management
• Analytics & reports
• Team & promoter management
• Revenue tracking
• Full dashboard controls

Mobile is mainly optimized for:
• Viewing metrics
• Event scanning/check-ins
• Managing quick tasks on the go

Get the full app experience on your phone at app.sounditent.com.

- Sound It Team"""

    desktop_bullets = _welcome_bullet_rows([
        "Event creation tools &amp; ticketing tiers",
        "Real-time ticket approval &amp; guest management",
        "Analytics, revenue tracking &amp; payouts",
        "Staff scanner permissions &amp; promoter codes",
    ])
    mobile_bullets = _welcome_bullet_rows([
        "Live check-in QR scanning at the door",
        "Monitoring sales metrics &amp; notifications on the go",
    ])
    content_html = f"""
    <tr>
        <td bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:28px 24px;">
            <p style="margin:0 0 8px; color:#D4E600; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1.2px;">Organizer Approved</p>
            <h1 style="margin:0 0 14px; color:#FFFFFF; font-size:24px; font-weight:800; line-height:1.25;">Welcome to Sound It, {safe_name} 🎉</h1>
            <p style="margin:0 0 18px; color:#D4DDD4; font-size:15px; line-height:1.6;">
                Your organizer workspace is live. For full event setup and analytics, we recommend opening your dashboard on a laptop or desktop.
            </p>
            <h3 style="margin:0 0 8px; color:#FFFFFF; font-size:15px; font-weight:700;">Desktop gives you full access to:</h3>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px;">
                {desktop_bullets}
            </table>
            <h3 style="margin:0 0 8px; color:#FFFFFF; font-size:15px; font-weight:700;">Mobile is optimized for:</h3>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px;">
                {mobile_bullets}
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                    <td align="center" bgcolor="#D4E600" style="background-color:#D4E600; border-radius:999px;">
                        <a href="https://sounditent.com/login" target="_blank" style="display:inline-block; padding:14px 28px; color:#060D06; font-size:15px; font-weight:800; text-decoration:none; border-radius:999px;">Go to Organizer Dashboard &rarr;</a>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
    {_welcome_pwa_install_card_html()}
    """
    html = _welcome_dark_email_shell(subject, content_html)
    return send_email(to_email, subject, body, html)


def send_artist_welcome_email(to_email: str, first_name: str = "") -> bool:
    """Welcome email for artist accounts (sent after admin approval)."""
    import html as _html
    raw_name = (first_name or "there").strip() or "there"
    safe_name = _html.escape(raw_name)
    subject = "Your Artist Account is Approved, Welcome to Sound It!"
    body = f"""Hi {raw_name},

Welcome to Sound It 🎉

We're excited to have you on the platform.

ARTISTS & DJs
Desktop access is best for:
• Uploading media & press kits
• Managing artist profiles
• Viewing booking requests
• Event collaborations & audience insights

Mobile is mainly useful for:
• Checking notifications & booking updates
• Messaging & quick account management

Get the full app experience on your phone at app.sounditent.com.

- Sound It Team"""

    desktop_bullets = _welcome_bullet_rows([
        "Uploading DJ mixes, press kits &amp; media",
        "Managing artist profiles &amp; stage rates",
        "Accepting booking requests &amp; event collaborations",
        "Tracking analytics &amp; audience insights",
    ])
    mobile_bullets = _welcome_bullet_rows([
        "Checking booking alerts &amp; direct messages",
        "Posting event recaps &amp; reels on the go",
    ])
    content_html = f"""
    <tr>
        <td bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:28px 24px;">
            <p style="margin:0 0 8px; color:#D4E600; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1.2px;">Artist &amp; DJ Approved</p>
            <h1 style="margin:0 0 14px; color:#FFFFFF; font-size:24px; font-weight:800; line-height:1.25;">Welcome to Sound It, {safe_name} 🎉</h1>
            <p style="margin:0 0 18px; color:#D4DDD4; font-size:15px; line-height:1.6;">
                Your artist profile is approved and visible to event organizers across China.
            </p>
            <h3 style="margin:0 0 8px; color:#FFFFFF; font-size:15px; font-weight:700;">Desktop access is best for:</h3>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px;">
                {desktop_bullets}
            </table>
            <h3 style="margin:0 0 8px; color:#FFFFFF; font-size:15px; font-weight:700;">Mobile is great for:</h3>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px;">
                {mobile_bullets}
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                    <td align="center" bgcolor="#D4E600" style="background-color:#D4E600; border-radius:999px;">
                        <a href="https://sounditent.com/login" target="_blank" style="display:inline-block; padding:14px 28px; color:#060D06; font-size:15px; font-weight:800; text-decoration:none; border-radius:999px;">Explore Your Artist Studio &rarr;</a>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
    {_welcome_pwa_install_card_html()}
    """
    html = _welcome_dark_email_shell(subject, content_html)
    return send_email(to_email, subject, body, html)


def send_vendor_welcome_email(to_email: str, first_name: str = "") -> bool:
    """Welcome email for vendor accounts (sent after admin approval)."""
    name = first_name or "there"
    subject = "Your Vendor Account is Approved, Welcome to Sound It!"
    body = f"""Hi {name},

Welcome to Sound It 🎉

We're excited to have you on the platform.

Sound It is designed for different types of users, and here's how to get the best experience depending on your role:

🛍️ VENDORS
Vendors are also encouraged to use a laptop or desktop for full setup and management.

Desktop access is best for:
• Product uploads
• Vendor profile setup
• Inventory management
• Sales tracking
• Full dashboard controls

Mobile is mainly useful for:
• Monitoring activity
• Quick updates
• Scanning during events
• Basic management on the move

Thank you for joining Sound It. We're building a smarter event and entertainment experience for everyone.

, Sound It Team"""

    html = _email_wrapper(
        subject,
        f"""<p>Hi {name},</p>
        <p>Welcome to <strong>Sound It</strong> 🎉</p>
        <p>We're excited to have you on the platform.</p>
        <p>Sound It is designed for different types of users, and here's how to get the best experience depending on your role:</p>
        <div style="background:#f9fafb; padding:20px; border-radius:12px; margin:16px 0;">
            <h3 style="color:#8a9000; margin:0 0 12px;">🛍️ VENDORS</h3>
            <p style="margin:0 0 12px;">Vendors are also encouraged to use a <strong>laptop or desktop</strong> for full setup and management.</p>
            <p style="margin:0 0 8px; font-weight:600;">Desktop access is best for:</p>
            <ul style="margin:0 0 16px; padding-left:20px; color:#ccc;">
                <li>Product uploads</li>
                <li>Vendor profile setup</li>
                <li>Inventory management</li>
                <li>Sales tracking</li>
                <li>Full dashboard controls</li>
            </ul>
            <p style="margin:0 0 8px; font-weight:600;">Mobile is mainly useful for:</p>
            <ul style="margin:0; padding-left:20px; color:#ccc;">
                <li>Monitoring activity</li>
                <li>Quick updates</li>
                <li>Scanning during events</li>
                <li>Basic management on the move</li>
            </ul>
        </div>
        <a href="https://sounditent.com/login" class="cta">Go to Dashboard</a>
        <p style="margin-top:24px; color:#888;">Thank you for joining Sound It.<br>We're building a smarter event and entertainment experience for everyone.</p>
        <p style="color:#888;">- Sound It Team</p>"""
    )
    return send_email(to_email, subject, body, html)


# ─── OTP Email ───

def send_otp_email(to_email: str, otp_code: str, purpose: str = "verification") -> bool:
    subject = "Your Sound It verification code"
    body = f"""Your Sound It verification code is: {otp_code}

This code will expire in 10 minutes.

If you didn't request this code, you can safely ignore this email.

, Sound It Team"""

    html = _email_wrapper(
        subject,
        f"""<p>Your verification code is:</p>
        <div class="code">{otp_code}</div>
        <p>This code will expire in <strong>10 minutes</strong>.</p>
        <p style="color:#888; font-size:13px;">If you didn't request this code, you can safely ignore this email.</p>"""
    )
    return send_email(to_email, subject, body, html)


# ─── Ticket Approved Email ───

def _decode_qr_bytes(qr_data: str) -> bytes:
    """Decode a base64 data URI into raw PNG bytes."""
    try:
        if qr_data.startswith("data:image"):
            # Strip the data URI prefix
            qr_data = qr_data.split(",", 1)[-1]
        return base64.b64decode(qr_data)
    except Exception:
        return b""


def send_ticket_approved_email(
    to_email: str,
    first_name: str,
    event_title: str,
    event_date: str,
    event_venue: str,
    tickets: List[dict],  # Each dict: {ticket_number, qr_code}
    quantity: int = 1
) -> bool:
    """Send ticket approval email with QR codes bundled in a ZIP attachment."""
    subject = f"Your tickets for {event_title} are confirmed!"
    name = first_name or "there"
    safe_title = "".join(c if c.isalnum() else "_" for c in event_title)[:30]

    # Build plain text body
    ticket_list_text = "\n".join(
        f"• Ticket #{i+1}: {t['ticket_number']}" for i, t in enumerate(tickets)
    )
    body = f"""Hi {name},

Great news! Your ticket order for "{event_title}" has been approved.

Event Details:
• Event: {event_title}
• Date: {event_date}
• Venue: {event_venue}
• Quantity: {quantity} ticket(s)

Your Tickets:
{ticket_list_text}

Please download the attached ZIP file and show each QR code at the entrance (one per person).
You can also view your tickets online: https://sounditent.com/tickets

, Sound It Team"""

    # Build clean HTML (no embedded base64 images - they break in many email clients)
    ticket_rows = "\n".join(
        f"""<tr>
            <td style="padding:10px 16px; border-bottom:1px solid #222; color:#8a9000; font-weight:700;">Ticket #{i+1}</td>
            <td style="padding:10px 16px; border-bottom:1px solid #222; color:#e5e5e5; font-family:monospace;">{t['ticket_number']}</td>
        </tr>"""
        for i, t in enumerate(tickets)
    )

    html = _email_wrapper(
        subject,
        f"""<p>Hi {name},</p>
        <p>Great news! Your ticket order for <strong>{event_title}</strong> has been approved.</p>
        <div style="background:#f9fafb; padding:16px; border-radius:12px; margin:16px 0;">
            <p style="margin:4px 0;"><strong>Event:</strong> {event_title}</p>
            <p style="margin:4px 0;"><strong>Date:</strong> {event_date}</p>
            <p style="margin:4px 0;"><strong>Venue:</strong> {event_venue}</p>
            <p style="margin:4px 0;"><strong>Quantity:</strong> {quantity} ticket(s)</p>
        </div>
        <p style="margin:0 0 12px; font-weight:600;">Your tickets:</p>
        <table style="width:100%; border-collapse:collapse; margin:0 0 20px;">
            {ticket_rows}
        </table>
        <p style="margin:0 0 16px;">📎 <strong>Download the attached ZIP file</strong> for your QR codes. Show each QR at the entrance (one per person).</p>
        <a href="https://sounditent.com/tickets" class="cta">View My Tickets</a>
        <p style="margin-top:24px; color:#888;">- Sound It Team</p>"""
    )

    # Build ZIP attachment with all QR codes
    attachments = []
    try:
        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            for i, t in enumerate(tickets):
                qr_bytes = _decode_qr_bytes(t.get("qr_code", ""))
                if qr_bytes:
                    filename = f"ticket_{i+1}_{t['ticket_number']}.png"
                    zf.writestr(filename, qr_bytes)
        zip_buffer.seek(0)
        zip_filename = f"soundit_tickets_{safe_title}.zip"
        attachments.append((zip_filename, zip_buffer.getvalue(), "application/zip"))
    except Exception as e:
        logger.warning(f"Failed to create ticket ZIP: {e}")

    return send_email(to_email, subject, body, html, attachments=attachments)


# ─── Account Approved Email ───

def send_account_approved_email(
    to_email: str,
    first_name: str,
    account_type: str  # "business", "artist", or "vendor"
) -> bool:
    name = first_name or "there"
    type_label = account_type.capitalize()
    subject = f"Your {type_label} account has been approved!"

    body = f"""Hi {name},

Congratulations! Your {type_label} account on Sound It China has been approved.

You can now:
• Create and manage events
• Access your dashboard
• Connect with your audience

Log in to get started: https://sounditent.com/login

, Sound It Team"""

    html = _email_wrapper(
        subject,
        f"""<p>Hi {name},</p>
        <p>Congratulations! Your <strong>{type_label}</strong> account on Sound It China has been approved.</p>
        <p>You can now create and manage events, access your dashboard, and connect with your audience.</p>
        <a href="https://sounditent.com/login" class="cta">Go to Dashboard</a>
        <p style="margin-top:24px; color:#888;">- Sound It Team</p>"""
    )
    return send_email(to_email, subject, body, html)


# ─── Account Rejected Email ───

def send_account_rejected_email(
    to_email: str,
    first_name: str,
    account_type: str,
    reason: Optional[str] = None
) -> bool:
    name = first_name or "there"
    type_label = account_type.capitalize()
    subject = f"Your {type_label} account application"

    reason_text = f"\nReason: {reason}\n" if reason else ""
    body = f"""Hi {name},

Thank you for applying for a {type_label} account on Sound It China.

Unfortunately, your application could not be approved at this time.{reason_text}

If you have any questions, please contact our support team.

, Sound It Team"""

    reason_html = f"<p><strong>Reason:</strong> {reason}</p>" if reason else ""
    html = _email_wrapper(
        subject,
        f"""<p>Hi {name},</p>
        <p>Thank you for applying for a <strong>{type_label}</strong> account on Sound It China.</p>
        <p>Unfortunately, your application could not be approved at this time.</p>
        {reason_html}
        <p>If you have any questions, please contact our support team.</p>
        <p style="margin-top:24px; color:#888;">- Sound It Team</p>"""
    )
    return send_email(to_email, subject, body, html)


# ─── Legacy wrappers (kept for backwards compatibility) ───

def send_ticket_confirmation(
    to_email: str,
    order_details: dict,
    tickets: List[dict],
    event_details: dict
) -> bool:
    """Send ticket confirmation email."""
    subject = f"Your tickets for {event_details.get('title', 'the event')}"
    body = f"Hi! Your ticket order (#{order_details.get('id')}) is confirmed. See you at the event!"
    return send_email(to_email, subject, body)


def send_booking_status_update_email(
    to_email: str,
    requester_name: str,
    artist_name: str,
    event_name: str,
    event_date: Optional[str],
    event_city: Optional[str],
    status: str,  # "accepted" or "rejected"
    rejection_reason: Optional[str] = None
) -> bool:
    """Send email to requester when artist accepts or rejects a booking."""
    status_label = status.capitalize()
    subject = f"Your booking request for {event_name or 'an event'} was {status_label}"
    name = requester_name or "there"
    safe_event = event_name or "TBD"
    safe_date = event_date or "TBD"
    safe_city = event_city or "TBD"
    dashboard_url = "https://sounditent.com/dashboard/user"

    if status.lower() == "accepted":
        body = f"""Hi {name},

Great news! {artist_name} has accepted your booking request for "{safe_event}".

Event Details:
• Status: Accepted
• Event: {safe_event}
• Date: {safe_date}
• City: {safe_city}
• Artist: {artist_name}

You can view and manage your booking here: {dashboard_url}

- Sound It Team"""

        html = _email_wrapper(
            subject,
            f"""<p style="font-size: 16px; margin-bottom: 12px;">Hi <strong>{name}</strong>,</p>
            <p style="font-size: 15px; line-height: 1.6; margin-bottom: 20px;">Great news! <strong>{artist_name}</strong> has <span style="background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 13px;">accepted</span> your booking request for <strong>{safe_event}</strong>.</p>
            
            <div class="card-box" style="border-left: 4px solid #22c55e; padding: 20px; border-radius: 12px; margin: 22px 0;">
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; width: 90px; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Status</td>
                        <td style="padding: 7px 0;"><span style="background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 12px;">Confirmed</span></td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Artist</td>
                        <td style="padding: 7px 0; font-weight: 700; color: #111111;">{artist_name}</td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Event</td>
                        <td style="padding: 7px 0; font-weight: 600;">{safe_event}</td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Date</td>
                        <td style="padding: 7px 0;">{safe_date}</td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">City</td>
                        <td style="padding: 7px 0; text-transform: capitalize;">{safe_city}</td>
                    </tr>
                </table>
            </div>

            <div style="margin: 28px 0 16px 0;">
                <a href="{dashboard_url}" class="cta" style="background-color: #d3da0c !important; color: #000000 !important; font-weight: 800; font-size: 15px; padding: 14px 32px; border-radius: 12px; text-decoration: none; display: inline-block; box-shadow: 0 4px 15px rgba(211, 218, 12, 0.35);">View Booking in Dashboard</a>
            </div>
            <p style="margin-top: 24px; color: #71717a; font-size: 14px;">- Sound It Team</p>"""
        )
    else:
        reason_row = f"""<tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Reason</td>
                        <td style="padding: 7px 0; color: #71717a; font-style: italic;">{rejection_reason}</td>
                    </tr>""" if rejection_reason else ""
        body = f"""Hi {name},

Unfortunately, {artist_name} has declined your booking request for "{safe_event}".

Event Details:
• Status: Declined
• Event: {safe_event}
• Date: {safe_date}
• City: {safe_city}
• Artist: {artist_name}
{rejection_reason and f'• Reason: {rejection_reason}' or ''}

You can submit a new request or explore other verified artists here: https://sounditent.com/artists

- Sound It Team"""

        html = _email_wrapper(
            subject,
            f"""<p style="font-size: 16px; margin-bottom: 12px;">Hi <strong>{name}</strong>,</p>
            <p style="font-size: 15px; line-height: 1.6; margin-bottom: 20px;">Unfortunately, <strong>{artist_name}</strong> has <span style="background-color: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 13px;">declined</span> your booking request for <strong>{safe_event}</strong>.</p>
            
            <div class="card-box" style="border-left: 4px solid #ef4444; padding: 20px; border-radius: 12px; margin: 22px 0;">
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; width: 90px; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Status</td>
                        <td style="padding: 7px 0;"><span style="background-color: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 12px;">Declined</span></td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Artist</td>
                        <td style="padding: 7px 0; font-weight: 700; color: #111111;">{artist_name}</td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Event</td>
                        <td style="padding: 7px 0; font-weight: 600;">{safe_event}</td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Date</td>
                        <td style="padding: 7px 0;">{safe_date}</td>
                    </tr>
                    <tr>
                        <td style="padding: 7px 0; color: #71717a; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">City</td>
                        <td style="padding: 7px 0; text-transform: capitalize;">{safe_city}</td>
                    </tr>
                    {reason_row}
                </table>
            </div>

            <div style="margin: 28px 0 16px 0;">
                <a href="https://sounditent.com/artists" class="cta" style="background-color: #d3da0c !important; color: #000000 !important; font-weight: 800; font-size: 15px; padding: 14px 32px; border-radius: 12px; text-decoration: none; display: inline-block; box-shadow: 0 4px 15px rgba(211, 218, 12, 0.35);">Find Other Artists</a>
            </div>
            <p style="margin-top: 24px; color: #71717a; font-size: 14px;">- Sound It Team</p>"""
        )

    return send_email(to_email, subject, body, html)


def send_contact_form_email(
    name: str,
    email: str,
    subject: str,
    message: str
) -> bool:
    """Send contact form notification."""
    full_subject = f"Contact Form: {subject}"
    body = f"From: {name} <{email}>\n\n{message}"
    return send_email(email, full_subject, body)


def send_password_reset_email(
    to_email: str,
    reset_token: str,
    reset_url: str
) -> bool:
    """Send password reset email with reset link."""
    subject = "Reset your Sound It password"
    body = (
        f"Hello,\n\n"
        f"You requested a password reset. Click the link below to reset your password:\n\n"
        f"{reset_url}\n\n"
        f"This link will expire in 1 hour.\n\n"
        f"If you didn't request this, you can safely ignore this email.\n\n"
        f", Sound It Team"
    )
    html = _email_wrapper(
        subject,
        f"""<p>Hello,</p>
        <p>You requested a password reset. Click the link below to reset your password:</p>
        <a href="{reset_url}" class="cta">Reset Password</a>
        <p style="color:#888; margin-top:16px;">This link will expire in 1 hour.</p>
        <p style="color:#888;">If you didn't request this, you can safely ignore this email.</p>"""
    )
    return send_email(to_email, subject, body, html)


def send_password_changed_confirmation(to_email: str) -> bool:
    """Send password changed confirmation."""
    subject = "Your Sound It password was changed"
    body = (
        "Hello,\n\n"
        "Your password was successfully changed.\n\n"
        "If you didn't make this change, please contact support immediately.\n\n"
        ", Sound It Team"
    )
    return send_email(to_email, subject, body)


def send_broadcast_email(
    to_emails: List[str],
    subject: str,
    body: str,
    html_body: Optional[str] = None
) -> dict:
    """Send broadcast email to multiple recipients (with marketing unsubscribe enforcement)."""
    sent = 0
    failed = 0
    for email in to_emails:
        if send_email(email, subject, body, html_body, is_marketing=True, unsubscribe_scope="marketing"):
            sent += 1
        else:
            failed += 1
    return {"sent": sent, "failed": failed}


def send_test_email(to_email: str = "djfredmax221@gmail.com") -> bool:
    """Send a modern test email to demonstrate the upgraded Sound It template."""
    subject = "🎉 Welcome to Sound It, Modern Design Upgrade"
    body = (
        "Hi Fred Max,\n\n"
        "This is a test email demonstrating the new Sound It email template.\n\n"
        "Features:\n"
        "• Black header bar with the new lime drum brand mark\n"
        "• Light, client-safe layout that renders consistently in Gmail/Apple Mail (incl. dark modes)\n"
        "• Favicon and Apple Touch Icon integrated for email client avatar resolution\n\n"
        ", Sound It Team"
    )
    html = _email_wrapper(
        subject,
        """<div style="text-align: center; margin-bottom: 24px;">
            <span style="background-color: rgba(211, 218, 12, 0.15); color: #8a9000; border: 1px solid rgba(211, 218, 12, 0.4); padding: 6px 16px; border-radius: 20px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; display: inline-block;">
                EMAIL TEMPLATE REDESIGN
            </span>
        </div>
        <h2 style="color: #18181b; font-size: 24px; font-weight: 800; margin: 0 0 16px 0; text-align: center; letter-spacing: -0.5px;">
            Welcome to the New Sound It Experience!
        </h2>
        <p style="font-size: 15px; color: #3f3f46; line-height: 1.65; margin-bottom: 18px;">
            Hi <strong>Fred Max</strong>,
        </p>
        <p style="font-size: 15px; color: #3f3f46; line-height: 1.65; margin-bottom: 20px;">
            We have upgraded our entire email delivery system with a clean, light design built for every email client.
        </p>

        <div style="background-color: #f9fafb; border: 1px solid #e4e4e7; border-radius: 12px; padding: 22px; margin: 24px 0;">
            <h3 style="color: #8a9000; font-size: 15px; font-weight: 700; margin: 0 0 14px 0; text-transform: uppercase; letter-spacing: 1px;">
                🚀 Key Enhancements:
            </h3>
            <ul style="margin: 0; padding-left: 20px; color: #52525b; font-size: 14px; line-height: 1.8;">
                <li><strong style="color:#18181b;">Black Header with New Brand Mark:</strong> The new Sound It drum logo sits on a black bar so the lime mark stays vivid in every client.</li>
                <li><strong style="color:#18181b;">Email Avatar &amp; Favicon:</strong> Formatted sender name <code style="color:#8a9000; background:#f4f4f5; padding:2px 6px; border-radius:4px;">Sound It &lt;support@sounditent.com&gt;</code> and embedded Apple Touch Icon / Favicon tags.</li>
                <li><strong style="color:#18181b;">Light, Client-Safe Design:</strong> White card on a light gray canvas renders consistently in Gmail, Apple Mail, Outlook, and their dark modes - no more unpredictable color inverting.</li>
            </ul>
        </div>

        <div style="text-align: center; margin: 32px 0 16px 0;">
            <a href="https://sounditent.com" class="cta">Launch Sound It Platform →</a>
        </div>
        """
    )
    return send_email(to_email, subject, body, html)


def send_organizer_announcement_email(
    to_emails: List[str],
    announcement_title: str,
    announcement_body: str,
    organizer_name: str,
    event_title: Optional[str] = None,
    event_id: Optional[int] = None
) -> dict:
    """Send an organizer broadcast announcement email to multiple recipients."""
    if not to_emails:
        return {"sent": 0, "failed": 0}

    subject = f"📢 {announcement_title}"
    if event_title:
        subject += f", {event_title}"

    plain_body = f"Announcement from {organizer_name}:\n\n{announcement_title}\n\n{announcement_body}\n\n, Sound It Platform"
    
    event_url = f"https://sounditent.com/events/{event_id}" if event_id else "https://sounditent.com"

    html_content = f"""
    <div style="text-align: center; margin-bottom: 24px;">
        <span style="background-color: rgba(211, 218, 12, 0.15); color: #8a9000; border: 1px solid rgba(211, 218, 12, 0.4); padding: 6px 16px; border-radius: 20px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; display: inline-block;">
            📢 ORGANIZER ANNOUNCEMENT
        </span>
    </div>
    <h2 style="color: #18181b; font-size: 24px; font-weight: 800; margin: 0 0 8px 0; text-align: center; letter-spacing: -0.5px;">
        {announcement_title}
    </h2>
    {f'<p style="text-align: center; color: #8a9000; font-size: 14px; font-weight: 600; margin-bottom: 20px;">Event: {event_title}</p>' if event_title else ''}
    <p style="font-size: 14px; color: #888888; margin-bottom: 20px;">
        Message from <strong>{organizer_name}</strong>:
    </p>

    <div style="background-color: #f9fafb; border: 1px solid #e4e4e7; border-radius: 12px; padding: 22px; margin: 20px 0;">
        <p style="font-size: 15px; color: #27272a; line-height: 1.7; white-space: pre-wrap; margin: 0;">
            {announcement_body}
        </p>
    </div>

    <div style="text-align: center; margin: 32px 0 16px 0;">
        <a href="{event_url}" class="cta">View Event Details →</a>
    </div>
    """

    full_html = _email_wrapper(subject, html_content)
    return send_broadcast_email(to_emails, subject, plain_body, full_html)


def send_admin_role_invite_email(
    to_email: str,
    name: str,
    role_name: str,
    invite_url: str,
    assigned_by_name: str = "Administrator"
) -> bool:
    """Send an invitation email to a user appointed to an admin role (Finance, Marketing, Community Manager, etc.)."""
    subject = f"🛡️ You've been invited to join Sound It as {role_name}"
    
    plain_body = f"""Hello {name},

You have been appointed to the {role_name} role on Sound It by {assigned_by_name}.

You now have access to the Sound It Admin Workspace tailored to your role.

Access your dashboard here:
{invite_url}

If you have any questions, please contact your administrator.

, Sound It Platform Team
"""

    html_content = f"""
    <div style="text-align: center; margin-bottom: 24px;">
        <span style="background-color: rgba(211, 218, 12, 0.15); color: #8a9000; border: 1px solid rgba(211, 218, 12, 0.4); padding: 6px 16px; border-radius: 20px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; display: inline-block;">
            🛡️ ADMIN ROLE INVITATION
        </span>
    </div>
    <h2 style="color: #18181b; font-size: 24px; font-weight: 800; margin: 0 0 8px 0; text-align: center; letter-spacing: -0.5px;">
        Welcome to the Team, {name}!
    </h2>
    <p style="text-align: center; color: #888888; font-size: 14px; margin-bottom: 24px;">
        You have been granted <strong>{role_name}</strong> permissions by {assigned_by_name}.
    </p>

    <div style="background-color: #f9fafb; border: 1px solid #e4e4e7; border-radius: 12px; padding: 22px; margin: 20px 0;">
        <p style="font-size: 14px; color: #e1e1e1; margin: 0 0 12px 0;">
            <strong>Your Role:</strong> <span style="color: #8a9000;">{role_name}</span>
        </p>
        <p style="font-size: 13px; color: #aaaaaa; margin: 0; line-height: 1.6;">
            Your account now has direct access to the specialized <strong>{role_name} Dashboard</strong>. When you log in, you will be taken directly to your management workspace.
        </p>
    </div>

    <div style="text-align: center; margin: 32px 0 16px 0;">
        <a href="{invite_url}" class="cta">Access {role_name} Dashboard →</a>
    </div>
    <p style="text-align: center; color: #666666; font-size: 12px; margin-top: 16px;">
        Direct link: <a href="{invite_url}" style="color: #8a9000;">{invite_url}</a>
    </p>
    """

    full_html = _email_wrapper(subject, html_content)
    return send_email(to_email, subject, plain_body, full_html)


def send_staff_invitation_email(
    to_email: str,
    staff_name: str,
    business_name: str,
    role_name: str,
    action_url: str,
    has_pin: bool = True,
    is_existing_user: bool = True,
) -> bool:
    """Send a staff role invitation email with instructions to accept and enter the organizer-assigned PIN/password."""
    if not is_deliverable_email(to_email):
        return False

    clean_biz = (business_name or "An Organizer").strip()
    clean_name = (staff_name or to_email.split("@")[0]).strip()
    clean_role = (role_name or "Staff").strip()
    subject = f"You have been invited as {clean_role} for {clean_biz} | Sound It"

    step_text = (
        "1. Open the Sound It app or click the button below and sign in to your account.\n"
        "2. Open Notifications (or the Team Invitation prompt) and click Accept.\n"
        "3. Enter your email and the Access PIN / Password given to you by the event organizer."
        if is_existing_user
        else "1. Open the Sound It login page using the button below.\n"
             "2. Sign in with your email and the Access PIN / Password given to you by the event organizer."
    )

    plain_body = f"""Hello {clean_name},

{clean_biz} has added you as {clean_role} staff on Sound It.

How to access your {clean_role} workspace:
{step_text}

Access link:
{action_url}

For your security, please ask your event organizer directly for the Access PIN / Password if you have not received it yet.

— Sound It Platform Team
"""

    pin_note = (
        "You will be asked to enter your <strong>email address</strong> and the <strong>Access PIN / Password</strong> assigned by the event organizer before accessing the workspace."
        if has_pin
        else "Click the button below to accept the invitation and open your workspace."
    )

    cta_label = f"Accept {clean_role} Invitation →" if is_existing_user else f"Sign In to {clean_role} Dashboard →"

    html_content = f"""
    <div style="text-align: center; margin-bottom: 24px;">
        <span style="background-color: rgba(211, 218, 12, 0.15); color: #6f7400; border: 1px solid rgba(211, 218, 12, 0.45); padding: 6px 16px; border-radius: 20px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; display: inline-block;">
            TEAM ACCESS INVITATION
        </span>
    </div>
    <h2 style="color: #18181b; font-size: 22px; font-weight: 800; margin: 0 0 8px 0; text-align: center;">
        Hello {clean_name}, you've been invited as {clean_role}
    </h2>
    <p style="text-align: center; color: #52525b; font-size: 14px; margin-bottom: 24px;">
        <strong>{clean_biz}</strong> has granted you <strong>{clean_role}</strong> access on Sound It.
    </p>

    <div style="background-color: #f9fafb; border: 1px solid #e4e4e7; border-radius: 12px; padding: 20px; margin: 20px 0;">
        <p style="font-size: 14px; color: #18181b; margin: 0 0 10px 0;">
            <strong>Account Email:</strong> {to_email}<br/>
            <strong>Assigned Role:</strong> {clean_role}
        </p>
        <p style="font-size: 13px; color: #3f3f46; margin: 0; line-height: 1.6;">
            {pin_note}
        </p>
    </div>

    <div style="text-align: center; margin: 28px 0 16px 0;">
        <a href="{action_url}" class="cta">{cta_label}</a>
    </div>
    <p style="text-align: center; color: #71717a; font-size: 12px; margin-top: 14px; word-break: break-all;">
        Direct link: <a href="{action_url}" style="color: #6f7400;">{action_url}</a>
    </p>
    """

    full_html = _email_wrapper(subject, html_content)
    return send_email(to_email, subject, plain_body, full_html)


def _abs_soundit_image_url(raw_url: Optional[str]) -> str:
    if not raw_url:
        return ""
    u = str(raw_url).strip()
    if not u:
        return ""
    if u.startswith("/var/www/soundit-uploads/"):
        u = u.replace("/var/www/soundit-uploads/", "/static/uploads/")
    if u.startswith("http://sounditent.com") or u.startswith("http://sounditent.cn"):
        u = u.replace("http://", "https://", 1)
    if u.startswith("/"):
        return f"https://sounditent.com{u}"
    if u.startswith("https://") or u.startswith("http://"):
        return u
    return ""


def render_weekly_digest_email_html(
    to_email: str,
    recipient_name: str,
    city_display: str,
    top_genres: Optional[List[str]],
    digest_items: Dict[str, List[Dict[str, Any]]],
    draft_id: Optional[int] = None,
    summary_intro: Optional[str] = None,
) -> str:
    """
    Renders a dark-mode responsive Weekly Personalized City Digest email:
    - Forest-Black canvas (#060D06), Olive-Obsidian cards (#0D160D), White headings (#FFFFFF),
      body copy (#D4DDD4), Electric Lime CTAs (#D4E600), <meta name="color-scheme" content="dark">,
      and one-click Notification Preferences / Unsubscribe links in footer.
    """
    import html as _html
    import urllib.parse

    safe_name = _html.escape(recipient_name or "there")
    safe_city = _html.escape(city_display or "Your City")
    safe_intro = _html.escape(
        summary_intro
        or f"Curated nightlife highlights in {city_display or 'your city'} tailored to what you explore on Sound It."
    )

    def _track_link(dest_path: str) -> str:
        clean_path = dest_path if dest_path and dest_path.startswith("/") else "/"
        if draft_id:
            qs = urllib.parse.urlencode({"next": clean_path})
            return f"https://sounditent.com/api/v1/agents/track-click/{draft_id}?{qs}"
        return f"https://sounditent.com{clean_path}"

    def _render_cards(section_title: str, items: List[Dict[str, Any]], cta_label: str) -> str:
        if not items:
            return ""
        cards_html = []
        for item in items:
            title_txt = _html.escape(str(item.get("title") or "Featured on Sound It"))
            subtitle_txt = _html.escape(str(item.get("subtitle") or ""))
            meta_txt = _html.escape(str(item.get("meta") or ""))
            href = _html.escape(_track_link(str(item.get("action_url") or "/")))
            img_url = _abs_soundit_image_url(item.get("image_url"))
            img_block = (
                f'<a href="{href}" target="_blank" style="display:block; margin-bottom:12px;">'
                f'<img src="{_html.escape(img_url)}" alt="{title_txt}" width="500" '
                f'style="display:block; width:100%; max-width:500px; height:156px; object-fit:cover; border-radius:10px; border:1px solid #1E2E1E;" />'
                f"</a>"
                if img_url
                else ""
            )
            meta_block = (
                f'<p style="margin:0 0 12px; color:#9AA89A; font-size:12.5px; line-height:1.45;">{meta_txt}</p>'
                if meta_txt
                else ""
            )
            sub_block = (
                f'<p style="margin:0 0 6px; color:#D4DDD4; font-size:13.5px; line-height:1.5;">{subtitle_txt}</p>'
                if subtitle_txt
                else ""
            )
            cards_html.append(
                f"""
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:12px;">
                    <tr>
                        <td bgcolor="#060D06" style="background-color:#060D06; border:1px solid #1E2E1E; border-radius:12px; padding:16px;">
                            {img_block}
                            <h3 style="margin:0 0 6px; color:#FFFFFF; font-size:16px; font-weight:700; line-height:1.35;">{title_txt}</h3>
                            {sub_block}
                            {meta_block}
                            <a href="{href}" target="_blank" style="display:inline-block; background-color:#D4E600; color:#060D06; padding:10px 18px; border-radius:9999px; font-weight:700; font-size:13px; text-decoration:none;">
                                {_html.escape(cta_label)} &rarr;
                            </a>
                        </td>
                    </tr>
                </table>
                """
            )
        return f"""
        <tr><td height="14" style="font-size:0; line-height:0;">&nbsp;</td></tr>
        <tr>
            <td bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:20px 20px 10px;">
                <div style="color:#D4E600; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1.6px; margin-bottom:12px;">
                    {_html.escape(section_title)}
                </div>
                {''.join(cards_html)}
            </td>
        </tr>
        """

    genre_pills = ""
    if top_genres:
        pills = [
            f'<span style="display:inline-block; background-color:#142014; border:1px solid #1E2E1E; color:#D4E600; font-size:11px; font-weight:600; padding:4px 10px; border-radius:9999px; margin:4px 4px 0 0;">{_html.escape(str(g))}</span>'
            for g in top_genres[:4]
        ]
        genre_pills = f'<div style="margin-top:12px;">{"".join(pills)}</div>'

    events_html = _render_cards(
        f"Upcoming Events in {safe_city}",
        digest_items.get("events") or [],
        "View Event & Tickets",
    )
    artists_html = _render_cards(
        "DJs & Artists Spotlight",
        digest_items.get("artists") or [],
        "Explore Artist",
    )
    venues_html = _render_cards(
        "Featured Venue",
        digest_items.get("venues") or [],
        "View Venue",
    )

    unsub_url = _html.escape(build_unsubscribe_url(to_email, scope="digest"))
    prefs_url = _html.escape(_track_link("/settings/notifications"))
    discover_url = _html.escape(_track_link("/discovery"))

    content_tables = f"""
    <tr>
        <td bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:24px;">
            <div style="color:#D4E600; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1.6px; margin-bottom:8px;">
                Thursday Weekly City Digest &bull; {safe_city}
            </div>
            <h1 style="margin:0 0 10px; color:#FFFFFF; font-size:22px; font-weight:800; line-height:1.25;">
                Hey {safe_name}, your week in {safe_city}
            </h1>
            <p style="margin:0; color:#D4DDD4; font-size:14.5px; line-height:1.6;">
                {safe_intro}
            </p>
            {genre_pills}
            <div style="margin-top:18px;">
                <a href="{discover_url}" target="_blank" style="display:inline-block; background-color:#D4E600; color:#060D06; padding:12px 22px; border-radius:9999px; font-weight:700; font-size:13.5px; text-decoration:none;">
                    Explore Full {safe_city} Guide &rarr;
                </a>
            </div>
        </td>
    </tr>
    {events_html}
    {artists_html}
    {venues_html}
    <tr><td height="14" style="font-size:0; line-height:0;">&nbsp;</td></tr>
    <tr>
        <td align="center" bgcolor="#0D160D" style="background-color:#0D160D; border:1px solid #1E2E1E; border-radius:16px; padding:18px 20px; text-align:center;">
            <p style="margin:0 0 8px; color:#D4DDD4; font-size:12.5px; line-height:1.5;">
                Receiving your Thursday digest based on your Sound It preferences &amp; city activity.
            </p>
            <p style="margin:0; font-size:12px; line-height:1.6;">
                <a href="{prefs_url}" target="_blank" style="color:#D4E600; font-weight:700; text-decoration:underline;">Notification Preferences</a>
                &nbsp;&nbsp;&bull;&nbsp;&nbsp;
                <a href="{unsub_url}" target="_blank" style="color:#9AA89A; text-decoration:underline;">One-Click Unsubscribe</a>
            </p>
        </td>
    </tr>
    """

    return _welcome_dark_email_shell(f"Your Weekly Sound It Digest — {city_display}", content_tables)


def send_weekly_digest_email(
    to_email: str,
    subject: str,
    plain_body: str,
    recipient_name: str,
    city_display: str,
    top_genres: Optional[List[str]],
    digest_items: Dict[str, List[Dict[str, Any]]],
    draft_id: Optional[int] = None,
    summary_intro: Optional[str] = None,
) -> bool:
    html_body = render_weekly_digest_email_html(
        to_email=to_email,
        recipient_name=recipient_name,
        city_display=city_display,
        top_genres=top_genres,
        digest_items=digest_items,
        draft_id=draft_id,
        summary_intro=summary_intro,
    )
    return send_email(
        to_email=to_email,
        subject=subject,
        body=plain_body,
        html_body=html_body,
        is_marketing=True,
        include_unsubscribe=True,
        unsubscribe_scope="digest",
    )




