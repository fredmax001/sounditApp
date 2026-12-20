from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from jwt import InvalidTokenError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from database import get_db
from models import User, UserStatus
from config import get_settings

settings = get_settings()


# REDACTED_PLACEHOLDER hashing
import bcrypt
# Monkey patch bcrypt for passlib compatibility
if not hasattr(bcrypt, '__about__'):
    class About:
        __version__ = bcrypt.__version__
    bcrypt.__about__ = About()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# JWT setup
security = HTTPBearer(auto_error=False)



def verify_REDACTED_PLACEHOLDER(plain_REDACTED_PLACEHOLDER: str, hashed_REDACTED_PLACEHOLDER: str) -> bool:
    try:
        return pwd_context.verify(plain_REDACTED_PLACEHOLDER, hashed_REDACTED_PLACEHOLDER)
    except Exception:
        # Fallback for bcrypt version mismatch
        import bcrypt
        try:
            return bcrypt.checkpw(plain_REDACTED_PLACEHOLDER.encode('utf-8'), hashed_REDACTED_PLACEHOLDER.encode('utf-8'))
        except Exception:
            return False


def get_REDACTED_PLACEHOLDER_hash(REDACTED_PLACEHOLDER: str) -> str:
    try:
        return pwd_context.hash(REDACTED_PLACEHOLDER)
    except Exception:
        # Fallback for bcrypt version mismatch
        import bcrypt
        return bcrypt.hashpw(REDACTED_PLACEHOLDER.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')


def REDACTED_PLACEHOLDER(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(hours=settings.JWT_EXPIRATION_HOURS)
    
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt


def decode_REDACTED_PLACEHOLDER(REDACTED_PLACEHOLDER: str) -> Optional[dict]:
    try:
        payload = jwt.decode(REDACTED_PLACEHOLDER, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
        return payload
    except InvalidTokenError:
        return None


ACCESS_COOKIE_NAME = "soundit_access_token"
REFRESH_COOKIE_NAME = "soundit_refresh_token"


def issue_user_access_token(user: User, expires_delta: Optional[timedelta] = None) -> str:
    """Create a user access JWT embedding the current token_version ('tv') for instant revocation."""
    tv = int(getattr(user, "token_version", 0) or 0)
    return REDACTED_PLACEHOLDER(data={"sub": str(user.id), "tv": tv}, expires_delta=expires_delta)


def set_auth_cookies(response: Response, access_token: str, refresh_token: Optional[str] = None) -> None:
    """Set HttpOnly, Secure (in prod), SameSite=Lax cookies alongside Bearer tokens for web clients."""
    secure = not settings.DEBUG
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=secure,
        samesite="lax",
        max_age=settings.JWT_EXPIRATION_HOURS * 3600,
        path="/",
    )
    if refresh_token:
        response.set_cookie(
            key=REFRESH_COOKIE_NAME,
            value=refresh_token,
            httponly=True,
            secure=secure,
            samesite="lax",
            max_age=30 * 86400,
            path="/api/v1/auth",
        )


def clear_auth_cookies(response: Response) -> None:
    """Clear auth cookies on logout."""
    secure = not settings.DEBUG
    response.delete_cookie(key=ACCESS_COOKIE_NAME, path="/", secure=secure, httponly=True, samesite="lax")
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/v1/auth", secure=secure, httponly=True, samesite="lax")


def normalize_staff_permissions(role: Optional[str], permissions: Optional[dict]) -> dict:
    """Return effective staff permissions, applying role defaults.

    Staff tokens authenticate as the business owner's account, so every
    sensitive business endpoint must consult these flags explicitly.
    """
    perms = dict(permissions or {})
    role_lower = (role or "").strip().lower()
    if role_lower == "manager":
        perms.setdefault("financials", True)
        perms.setdefault("ordersApproval", True)
        perms.setdefault("payouts", True)
        perms.setdefault("qrScanner", True)
        perms.setdefault("checkedInInfo", True)
    elif role_lower == "finance":
        perms.setdefault("financials", True)
        perms.setdefault("ordersApproval", True)
        perms.setdefault("payouts", True)
        perms.setdefault("qrScanner", False)
        perms.setdefault("checkedInInfo", False)
    else:
        perms.setdefault("financials", False)
        perms.setdefault("ordersApproval", False)
        perms.setdefault("payouts", False)
        perms.setdefault("qrScanner", role_lower in ("cashier", "guest check-in", "guest check-in staff", "scanner", "check-in"))
        perms.setdefault("checkedInInfo", role_lower in ("cashier", "guest check-in", "guest check-in staff", "scanner", "check-in"))
    return perms


def staff_allows(user: "User", permission: str) -> bool:
    """True when the caller may perform `permission`.

    Business owners (no staff context) always pass. Staff tokens only pass when
    the corresponding flag is granted on their membership.
    """
    ctx = getattr(user, "_staff_context", None)
    if not ctx:
        return True
    perms = ctx.get("staff_permissions") or {}
    return bool(perms.get(permission))


def _is_access_token_payload(payload: dict) -> bool:
    """Only tokens minted as access tokens may authenticate API requests.

    Intermediate tokens (2FA challenge, password reset, refresh) carry a
    `purpose`/`type` claim and must never be accepted as access tokens.
    """
    purpose = payload.get("purpose") or payload.get("type")
    return purpose in (None, "access")


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db)
) -> User:
    raw_token = credentials.credentials if credentials else request.cookies.get(ACCESS_COOKIE_NAME)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    payload = decode_REDACTED_PLACEHOLDER(raw_token)
    
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Reject purpose-scoped tokens (2FA challenge, password reset, refresh) so they
    # can never be replayed as a full access token.
    if not _is_access_token_payload(payload):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Handle staff tokens (sub = "staff:123")
    if isinstance(user_id, str) and user_id.startswith("staff:"):
        from models import StaffMember
        staff_id = int(user_id.split(":")[1])
        staff = db.query(StaffMember).filter(StaffMember.id == staff_id).first()
        if not staff or staff.status != "Active":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Staff account not found or inactive",
                headers={"WWW-Authenticate": "Bearer"},
            )
        # Return the business user that the staff belongs to
        user = db.query(User).filter(User.id == staff.business_id).first()
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Business user not found",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if user.status != UserStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Business owner account is not active",
            )
        staff_token_tv = payload.get("tv", 0)
        current_staff_tv = int(getattr(staff, "token_version", 0) or 0)
        try:
            if int(staff_token_tv) != current_staff_tv:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Staff session has been revoked. Please sign in again.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )
        # Attach staff info to user for downstream use
        biz_name = (
            (user.business_profile.business_name if user.business_profile and user.business_profile.business_name else None)
            or (user.organizer_profile.organization_name if user.organizer_profile and user.organizer_profile.organization_name else None)
            or f"{user.first_name or ''} {user.last_name or ''}".strip()
            or user.email
        )
        user._staff_context = {
            "staff_id": staff.id,
            "staff_name": staff.full_name,
            "staff_email": staff.email,
            "staff_phone": staff.phone,
            "staff_role": staff.role,
            "staff_permissions": normalize_staff_permissions(staff.role, staff.permissions),
            "business_name": biz_name,
            "event_id": payload.get("event_id"),
        }
        return user
    
    try:
        user = db.query(User).filter(User.id == int(user_id)).first()
    except (ValueError, TypeError):
        user = db.query(User).filter(User.email == str(user_id)).first()
    
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is not active",
        )

    token_tv = payload.get("tv", 0)
    current_tv = int(getattr(user, "token_version", 0) or 0)
    try:
        if int(token_tv) != current_tv:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been revoked. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    return user


def require_staff_permission(permission: str):
    """Dependency factory gating a business endpoint behind a staff permission.

    Owners bypass the check; Manager/Finance staff are evaluated against their
    granted permissions so a check-in badge can never reach financial tooling.
    """
    async def checker(current_user: User = Depends(get_current_user)) -> User:
        if not staff_allows(current_user, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your staff role does not allow this action (missing '{permission}' permission)",
            )
        return current_user
    return checker


def require_business_owner_or_manager(current_user: User = Depends(get_current_user)) -> User:
    """Block non-manager staff from owner-level operations (events, profile, payouts)."""
    ctx = getattr(current_user, "_staff_context", None)
    if ctx and (ctx.get("staff_role") or "").strip().lower() != "manager":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the business owner or a Manager can perform this action",
        )
    return current_user


async def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db)
) -> Optional[User]:
    raw_token = credentials.credentials if credentials else request.cookies.get(ACCESS_COOKIE_NAME)
    if not raw_token:
        return None
        
    payload = decode_REDACTED_PLACEHOLDER(raw_token)
    
    if payload is None:
        return None

    if not _is_access_token_payload(payload):
        return None
    
    user_id = payload.get("sub")
    if user_id is None:
        return None
    
    if isinstance(user_id, str) and user_id.startswith("staff:"):
        from models import StaffMember
        staff_id = int(user_id.split(":")[1])
        staff = db.query(StaffMember).filter(StaffMember.id == staff_id).first()
        if not staff or staff.status != "Active":
            return None
        user = db.query(User).filter(User.id == staff.business_id).first()
        if user is None or user.status != UserStatus.ACTIVE:
            return None
        # Mirror get_current_user: without this context a staff token would be
        # indistinguishable from the business owner and bypass staff gating.
        user._staff_context = {
            "staff_id": staff.id,
            "staff_name": staff.full_name,
            "staff_email": staff.email,
            "staff_phone": staff.phone,
            "staff_role": staff.role,
            "staff_permissions": normalize_staff_permissions(staff.role, staff.permissions),
            "business_name": None,
            "event_id": payload.get("event_id"),
        }
        return user

    try:
        user = db.query(User).filter(User.id == int(user_id)).first()
    except (ValueError, TypeError):
        user = db.query(User).filter(User.email == str(user_id)).first()
    
    if user is None or user.status != UserStatus.ACTIVE:
        return None

    try:
        if int(payload.get("tv", 0)) != int(getattr(user, "token_version", 0) or 0):
            return None
    except (ValueError, TypeError):
        return None
        
    return user


# Alias for clarity
get_current_user_optional = get_optional_user


async def get_current_active_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user


async def require_admin(current_user: User = Depends(get_current_user)) -> User:
    from models import UserRole
    if current_user.role not in [UserRole.ADMIN, UserRole.SUPER_ADMIN]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user


async def require_super_admin(current_user: User = Depends(get_current_user)) -> User:
    from models import UserRole
    if current_user.role != UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Admin access required",
        )
    return current_user


def forbid_admin_consumer_action(current_user: User, action_label: str = "consumer actions") -> None:
    """Strictly isolates admin/super_admin accounts from consumer commerce & social actions."""
    from models import UserRole
    if current_user and current_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Admin accounts are restricted to the Admin Dashboard and cannot perform {action_label}.",
        )


def require_permission(permission: str):
    """Factory that returns a dependency checking a specific permission key.
    Super admins and legacy admins (admin_role_id is None) always pass."""
    async def checker(current_user: User = Depends(require_admin)) -> User:
        from models import UserRole
        if current_user.role == UserRole.SUPER_ADMIN:
            return current_user
        if current_user.role == UserRole.ADMIN and current_user.admin_role_id is None:
            return current_user
        role = current_user.admin_role
        if role and permission in role.permissions:
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Permission '{permission}' required",
        )
    return checker


async def require_organizer(current_user: User = Depends(get_current_user)) -> User:
    from models import UserRole
    # BUSINESS and ORGANIZER roles are unified - both can manage events
    if current_user.role not in [UserRole.ORGANIZER, UserRole.BUSINESS, UserRole.ADMIN, UserRole.SUPER_ADMIN]:
        from services.security_logger import log_security_event
        log_security_event(
            event_type="UNAUTHORIZED_ROLE_ACCESS",
            user_id=current_user.id,
            user_email=current_user.email,
            attempted_action="access_organizer_resource",
            details={"user_role": str(current_user.role)}
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organizer access required. Your account is not authorized as an event organizer.",
        )
    return current_user


async def require_vendor(current_user: User = Depends(get_current_user)) -> User:
    from models import UserRole
    if current_user.role not in [UserRole.ADMIN, UserRole.SUPER_ADMIN]:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Vendor accounts are disabled. Sound It is an entertainment-only platform.",
        )
    return current_user


async def require_artist(current_user: User = Depends(get_current_user)) -> User:
    from models import UserRole
    role_str = str(getattr(current_user, "role", "")).lower()
    role_type = str(getattr(current_user, "role_type", "")).lower()
    is_artist = (
        current_user.role in [UserRole.ARTIST, UserRole.ADMIN, UserRole.SUPER_ADMIN]
        or "artist" in role_str
        or "dj" in role_str
        or "artist" in role_type
        or "dj" in role_type
        or getattr(current_user, "artist_profile", None) is not None
    )
    if not is_artist:
        from services.security_logger import log_security_event
        log_security_event(
            event_type="UNAUTHORIZED_ROLE_ACCESS",
            user_id=current_user.id,
            user_email=current_user.email,
            attempted_action="access_artist_resource",
            details={"user_role": str(current_user.role)}
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Artist access required. Your account is not authorized as an artist.",
        )
    return current_user


# ─── Shared Password Validation ─────────────────────────────────────────────
import re as _re

def validate_password_strength(password: str) -> None:
    """Validate password meets security requirements. Shared across auth endpoints."""
    if len(password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters long"
        )
    if not _re.search(r'[A-Z]', password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must contain at least one uppercase letter"
        )
    if not _re.search(r'[a-z]', password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must contain at least one lowercase letter"
        )
    if not _re.search(r'\d', password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must contain at least one digit"
        )

# ── Public aliases (compatibility shims) ─────────────────────────────────────
# Modules that import these names directly can use them without aliasing.
get_password_hash   = get_REDACTED_PLACEHOLDER_hash
verify_password     = verify_REDACTED_PLACEHOLDER
create_access_token = REDACTED_PLACEHOLDER
