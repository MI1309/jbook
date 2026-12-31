from ninja import Router
from ninja_jwt.tokens import RefreshToken
from ninja_jwt.exceptions import TokenError
from ninja_jwt.settings import api_settings
from django.contrib.auth import authenticate, get_user_model
from django.db import IntegrityError, transaction
from django.db.models import F
from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from uuid import UUID
from google.oauth2 import id_token
from google.auth.transport import requests
from django.conf import settings
from ninja.errors import HttpError
from ninja_jwt.authentication import JWTAuth
from django.utils.http import urlsafe_base64_decode
from django.utils.encoding import force_str
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from core.decorators import rate_limit
from .models import TTSPointSession, UserProfile
from .privacy import email_lookup_digest, mask_email
from .services import request_password_reset

router = Router()
User = get_user_model()

class AuthBearer(JWTAuth):
    pass

# Schemas
class UserSchema(BaseModel):
    id: int
    username: str = Field(..., min_length=3, max_length=150)
    display_name: str = ""
    email: str
    level_target: int = Field(..., ge=1, le=5)
    is_staff: bool = False
    profile_image: str = ""
    tts_points: int = 0
    
    model_config = {"from_attributes": True}

class RegisterSchema(BaseModel):
    username: str = Field(..., min_length=3, max_length=150, pattern=r"^[\w.@+-]+$")
    email: EmailStr
    password: str = Field(..., min_length=8)
    level_target: int = Field(default=5, ge=1, le=5)

class LoginSchema(BaseModel):
    identifier: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1)

class TokenRefreshSchema(BaseModel):
    refresh: str = Field(..., min_length=1)

class TokenRefreshResponse(BaseModel):
    access: str
    refresh: Optional[str] = None


class ProfileUpdateSchema(BaseModel):
    profile_image: Optional[str] = Field(default=None, max_length=500)
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=150)

    @field_validator("profile_image")
    @classmethod
    def validate_profile_image(cls, value):
        if value in (None, ""):
            return value or ""
        if not value.startswith("https://"):
            raise ValueError("Profile image URL must use HTTPS")
        return value

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, value):
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("Display name must not be blank")
        return value


class TTSPointsClaimSchema(BaseModel):
    session_id: UUID
    points: int = Field(..., ge=0, le=5000)


class TTSPointsDeductSchema(BaseModel):
    points: int = Field(..., ge=1, le=1000)
    reason: Optional[str] = Field(default="hint", max_length=100)
    session_id: Optional[UUID] = None


class TTSPointsResetSchema(BaseModel):
    session_id: UUID


class TTSPointsResetSchema(BaseModel):
    session_id: UUID


class GoogleAuthSchema(BaseModel):
    token: str = Field(..., min_length=1)

class PasswordResetRequestSchema(BaseModel):
    email: EmailStr

class PasswordResetConfirmSchema(BaseModel):
    uid: str = Field(..., min_length=1)
    token: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8)

class PasswordResetOtpConfirmSchema(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=8)

class AuthResponse(BaseModel):
    access: str
    refresh: str
    user: UserSchema

def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


def serialize_user(user):
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "email": mask_email(user.get_private_email()),
        "level_target": user.level_target,
        "is_staff": user.is_staff,
        "profile_image": user.profile_image,
        "tts_points": user.tts_points,
    }

@router.post("/register", response=AuthResponse)
@rate_limit(key='ip', rate='10/h')  # Max 10 registrasi per IP per jam
def register(request, data: RegisterSchema):
    if User.objects.filter(email_lookup_hash=email_lookup_digest(data.email)).exists():
        raise HttpError(400, "Email already registered")
    if User.objects.filter(username=data.username).exists():
        raise HttpError(400, "Username already taken")
    
    try:
        user = User.objects.create_user(
            username=data.username,
            email=data.email,
            password=data.password,
            level_target=data.level_target
        )
    except IntegrityError:
        raise HttpError(400, "Registration failed")
    
    tokens = get_tokens_for_user(user)
    return {**tokens, "user": serialize_user(user)}

@router.post("/login", response=AuthResponse)
@rate_limit(key='ip', rate='30/m')  # Max 30 login per IP per menit
def login(request, data: LoginSchema):
    # Authenticate using email or username
    from django.db.models import Q
    email_hash = email_lookup_digest(data.identifier) if "@" in data.identifier else None
    user = User.objects.filter(
        Q(email_lookup_hash=email_hash) | Q(username=data.identifier)
    ).first()
    if user is None:
        raise HttpError(400, "User not found")
    
    # Check password
    if not user.check_password(data.password):
        raise HttpError(400, "Incorrect password")
        
    tokens = get_tokens_for_user(user)
    return {**tokens, "user": serialize_user(user)}


@router.post("/token/refresh", response=TokenRefreshResponse)
@rate_limit(key='ip', rate='60/m')
def refresh_token(request, data: TokenRefreshSchema):
    try:
        refresh = RefreshToken(data.refresh)
    except TokenError as exc:
        raise HttpError(401, "Refresh token tidak valid atau sudah kedaluwarsa.") from exc

    response = {"access": str(refresh.access_token)}
    if api_settings.ROTATE_REFRESH_TOKENS:
        if api_settings.BLACKLIST_AFTER_ROTATION:
            try:
                refresh.blacklist()
            except AttributeError:
                pass

        refresh.set_jti()
        refresh.set_exp()
        refresh.set_iat()
        response["refresh"] = str(refresh)

    return response


@router.post("/google", response=AuthResponse)
@rate_limit(key='ip', rate='20/h')  # Max 20 google auth per IP per jam
def google_auth(request, data: GoogleAuthSchema):
    try:
        google_client_id = settings.GOOGLE_CLIENT_ID or None

        if not settings.DEBUG and not google_client_id:
            raise HttpError(503, "Google sign-in is not configured")

        # If GOOGLE_CLIENT_ID is configured, strictly validate the audience claim.
        # If not configured (dev), only verify signature + expiry, but log a warning.
        if google_client_id:
            id_info = id_token.verify_oauth2_token(
                data.token,
                requests.Request(),
                google_client_id,
                clock_skew_in_seconds=10,
            )
        else:
            # Dev mode fallback: signature + expiry only.
            id_info = id_token.verify_oauth2_token(
                data.token,
                requests.Request(),
                clock_skew_in_seconds=10,
            )
            print("[WARNING] GOOGLE_CLIENT_ID not configured — Google auth audience NOT validated. "
                  "Set GOOGLE_CLIENT_ID in production to prevent token confusion attacks.")

        # Ensure the token issuer is actually Google
        if id_info.get('iss') not in ('accounts.google.com', 'https://accounts.google.com'):
            raise HttpError(400, "Invalid token issuer")
        if not id_info.get('email_verified'):
            raise HttpError(400, "Google account email not verified")

        email = id_info['email']
        name = id_info.get('name', email.split('@')[0])

        # Check if user exists
        user = User.objects.filter(email_lookup_hash=email_lookup_digest(email)).first()

        if not user:
            # Create new user
            # Generate a unique username based on email/name
            base_username = name.replace(" ", "").lower()
            username = base_username
            counter = 1
            while User.objects.filter(username=username).exists():
                username = f"{base_username}{counter}"
                counter += 1

            user = User.objects.create_user(
                username=username,
                email=email,
                password=None  # Unusable password
            )

        tokens = get_tokens_for_user(user)
        return {**tokens, "user": serialize_user(user)}

    except HttpError:
        raise
    except Exception as e:
        raise HttpError(400, "Google auth failed")

@router.get("/me", response=UserSchema, auth=JWTAuth())
@rate_limit(key='user', rate='120/m')  # Max 120 req per user per menit
def me(request):
    return serialize_user(request.auth)


@router.patch("/me/profile", response=UserSchema, auth=JWTAuth())
@rate_limit(key='user', rate='30/m')
def update_profile(request, data: ProfileUpdateSchema):
    update_fields = []
    if "profile_image" in data.model_fields_set:
        request.auth.profile_image = data.profile_image or ""
        update_fields.append("profile_image")
    if "display_name" in data.model_fields_set:
        request.auth.display_name = data.display_name
        update_fields.append("display_name")
    if update_fields:
        request.auth.save(update_fields=update_fields)
    return serialize_user(request.auth)


@router.post("/me/tts-points", response=UserSchema, auth=JWTAuth())
@rate_limit(key='user', rate='30/m')
def claim_tts_points(request, data: TTSPointsClaimSchema):
    with transaction.atomic():
        session, created = TTSPointSession.objects.get_or_create(
            user=request.auth,
            session_id=data.session_id,
            defaults={"points": data.points, "hint_points": 0},
        )
        if not created and session.points == 0 and data.points:
            session.points = data.points
            session.save(update_fields=["points"])
            created = True
        profile, _ = UserProfile.objects.get_or_create(
            user=request.auth,
            defaults={"total_tts_points": request.auth.tts_points},
        )
        if created and data.points:
            type(request.auth).objects.filter(pk=request.auth.pk).update(tts_points=F("tts_points") + data.points)
            UserProfile.objects.filter(pk=profile.pk).update(
                total_tts_points=F("total_tts_points") + data.points
            )

    request.auth.refresh_from_db(fields=["tts_points"])
    return serialize_user(request.auth)


@router.post("/me/tts-points/deduct", response=UserSchema, auth=JWTAuth())
@rate_limit(key='user', rate='60/m')
def deduct_tts_points(request, data: TTSPointsDeductSchema):
    user = request.auth
    if user.tts_points < data.points:
        raise HttpError(400, "Insufficient points")

    with transaction.atomic():
        type(user).objects.filter(pk=user.pk).update(tts_points=F("tts_points") - data.points)
        if data.session_id:
            session, _ = TTSPointSession.objects.get_or_create(
                user=user,
                session_id=data.session_id,
                defaults={"points": 0, "hint_points": 0},
            )
            TTSPointSession.objects.filter(pk=session.pk).update(
                hint_points=F("hint_points") + data.points,
            )

    user.refresh_from_db(fields=["tts_points"])
    return serialize_user(user)


@router.post("/me/tts-points/reset-session", response=UserSchema, auth=JWTAuth())
@rate_limit(key='user', rate='30/m')
def reset_tts_session(request, data: TTSPointsResetSchema):
    with transaction.atomic():
        user = type(request.auth).objects.select_for_update().get(pk=request.auth.pk)
        session = TTSPointSession.objects.select_for_update().filter(
            user=user,
            session_id=data.session_id,
        ).first()

        if session:
            profile, _ = UserProfile.objects.select_for_update().get_or_create(
                user=user,
                defaults={"total_tts_points": user.tts_points},
            )

            claimed_points = session.points
            refunded_hint_points = session.hint_points

            user.tts_points = max(0, user.tts_points - claimed_points + refunded_hint_points)
            profile.total_tts_points = max(0, profile.total_tts_points - claimed_points)
            user.save(update_fields=["tts_points"])
            profile.save(update_fields=["total_tts_points", "updated_at"])
            session.delete()

    return serialize_user(user)

@router.post("/password-reset")
@rate_limit(key='ip', rate='5/h')  # Max 5 password reset request per IP per jam
def password_reset_request(request, data: PasswordResetRequestSchema):
    outcome = request_password_reset(data.email, request)
    return {
        "account_exists": outcome.account_exists,
        "email_sent": outcome.email_sent,
        "message": (
            "Link reset sudah dikirim ke email Anda."
            if outcome.email_sent
            else "Email belum berhasil dikirim. Silakan hubungi admin."
            if outcome.account_exists
            else "Email tersebut belum terdaftar."
        ),
    }

@router.post("/password-reset-otp")
@rate_limit(key='ip', rate='10/m')  # Max 10 otp confirm per IP per menit
def password_reset_otp_confirm(request, data: PasswordResetOtpConfirmSchema):
    email_hash = email_lookup_digest(data.email)
    stored_otp = cache.get(f"otp_reset_{email_hash}")
    if stored_otp is None or stored_otp != data.otp.strip():
        raise HttpError(400, "OTP invalid or expired.")
    user = User.objects.filter(email_lookup_hash=email_hash).first()
    if not user:
        raise HttpError(400, "Invalid request.")
    user.set_password(data.new_password)
    user.save()
    cache.delete(f"otp_reset_{email_hash}")
    return {"message": "Password has been reset successfully."}

@router.post("/password-reset-confirm")
@rate_limit(key='ip', rate='10/m')  # Max 10 reset confirm per IP per menit
def password_reset_confirm(request, data: PasswordResetConfirmSchema):
    try:
        uid = force_str(urlsafe_base64_decode(data.uid))
        user = User.objects.get(pk=uid)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        user = None

    if user is not None and default_token_generator.check_token(user, data.token):
        user.set_password(data.new_password)
        user.save()
        return {"message": "Password has been reset with the new password."}
    else:
        raise HttpError(400, "Reset link is invalid or has expired.")
