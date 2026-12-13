"""Authentication endpoints — Week 1 task 1.3.

Registration, login, and logout endpoints that integrate with the OIDC
provider abstraction and issue self-signed JWT sessions. Email/password
registration and login (review package issue 3) run against the same
``users`` table and session machinery as the OIDC flow.
"""
from __future__ import annotations

from datetime import datetime as _datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_session
from app.core.encryption import decrypt
from app.core.models import User
from app.core.storage import audit, users
from app.services import auth, passwords
from app.services.oidc import get_oidc_provider
from app.services.mfa import verify_totp_code

router = APIRouter(tags=["auth"])

#: ``login_method`` / ``provider`` value for the built-in credential flow.
EMAIL_PASSWORD = "email_password"


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., max_length=254)
    password: str = Field(..., min_length=8, max_length=256)
    provider: str = Field(default="oidc")
    token: str | None = Field(default=None)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.rsplit("@", 1)[1]:
            raise ValueError("Invalid email address")
        return v


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str | None = Field(default=None, max_length=254)
    password: str | None = Field(default=None, min_length=8, max_length=256)
    login_method: str = Field(default="email_password")
    token: str | None = Field(default=None)
    #: 6-digit TOTP code, required at login when the user has MFA enabled.
    totp: str | None = Field(default=None, min_length=6, max_length=6)


class AuthResponse(BaseModel):
    token: str
    token_type: str = "Bearer"
    expiresIn: int
    subject: str
    provider: str
    #: One-time rotating refresh token (hashed server-side); issued by the
    #: email/password flow so the client can keep the session alive.
    refreshToken: str | None = None
    refreshTokenExpiresIn: int | None = None


class LogoutResponse(BaseModel):
    success: bool
    detail: str = ""


@router.post("/register", response_model=AuthResponse)
async def register(payload: RegisterRequest, session: Annotated[AsyncSession, Depends(get_session)]):
    if payload.provider == EMAIL_PASSWORD:
        return AuthResponse(**await _register_email_password(session, payload))

    provider = get_oidc_provider()
    if payload.provider != "oidc":
        raise HTTPException(status_code=400, detail="Unsupported registration provider")
    if payload.token is None:
        raise HTTPException(status_code=400, detail="OIDC authorization code required")

    auth_result = await provider.authenticate(payload.token)
    claims = auth_result["payload"]
    userinfo = auth_result["userinfo"]
    subject = await provider.normalize_subject(claims.get("sub", ""))

    existing = await auth.get_user_by_provider_sub(session, subject)
    if existing is not None:
        token = auth.create_token(subject, ttl=settings.auth_session_ttl)
        await audit.record_audit_event(
            session, existing.id, "auth.login", {"provider": provider.name}
        )
        return {"token": token, "token_type": "Bearer", "expiresIn": settings.auth_session_ttl, "subject": subject, "provider": provider.name}

    new_user = User(provider_sub=subject, email=payload.email, mfa_enabled=False)
    session.add(new_user)
    await session.commit()

    token = auth.create_token(subject, ttl=settings.auth_session_ttl)
    await audit.record_audit_event(
        session, new_user.id, "auth.register", {"provider": provider.name}
    )
    return {"token": token, "token_type": "Bearer", "expiresIn": settings.auth_session_ttl, "subject": subject, "provider": provider.name}


async def _register_email_password(session: AsyncSession, payload: RegisterRequest) -> dict:
    """Create an email/password account and issue its first session."""
    existing = await users.get_user_by_email(session, payload.email)
    if existing is not None:
        await audit.record_audit_event(
            session, None, "auth.register.denied", {"reason": "email_taken"}
        )
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    subject = users.new_email_subject()
    password_hash = passwords.hash_password(payload.password)
    user = await users.create_email_user(session, subject, payload.email, password_hash)

    token = auth.create_token(subject, ttl=settings.auth_session_ttl)
    _, refresh_plaintext = await auth.create_refresh_token(
        session, user, ttl_seconds=settings.auth_refresh_token_ttl
    )
    await audit.record_audit_event(
        session, user.id, "auth.register", {"provider": EMAIL_PASSWORD}
    )
    return {
        "token": token,
        "token_type": "Bearer",
        "expiresIn": settings.auth_session_ttl,
        "subject": subject,
        "provider": EMAIL_PASSWORD,
        "refreshToken": refresh_plaintext,
        "refreshTokenExpiresIn": settings.auth_refresh_token_ttl,
    }


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, session: Annotated[AsyncSession, Depends(get_session)]):
    if payload.token is not None:
        provider = get_oidc_provider()
        auth_result = await provider.authenticate(payload.token)
        claims = auth_result["payload"]
        subject = await provider.normalize_subject(claims.get("sub", ""))
    elif payload.email is not None:
        if payload.login_method != EMAIL_PASSWORD:
            raise HTTPException(status_code=400, detail="Unsupported login method")
        return AuthResponse(**await _login_email_password(session, payload))
    else:
        raise HTTPException(status_code=400, detail="Either email or OIDC token is required")

    user = await auth.get_user_by_provider_sub(session, subject)
    if user is None:
        await audit.record_audit_event(
            session, None, "auth.login.denied", {"provider": provider.name}
        )
        raise HTTPException(status_code=401, detail="User not found. Please register first.")

    token = auth.create_token(subject, ttl=settings.auth_session_ttl)
    await audit.record_audit_event(
        session, user.id, "auth.login", {"provider": provider.name}
    )
    return {"token": token, "token_type": "Bearer", "expiresIn": settings.auth_session_ttl, "subject": subject, "provider": provider.name}


def _as_aware_utc(value: _datetime) -> _datetime:
    """SQLite drops tzinfo on stored datetimes; read naive values as UTC."""
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


async def _register_failed_attempt(
    session: AsyncSession, user: User, reason: str
) -> None:
    """Count a failed credential attempt and lock the account past the threshold."""
    user.failed_login_count = (user.failed_login_count or 0) + 1
    if user.failed_login_count >= settings.password_lockout_threshold:
        user.locked_until = _datetime.now(timezone.utc) + timedelta(
            seconds=settings.password_lockout_seconds
        )
    await session.commit()
    await audit.record_audit_event(
        session, user.id, "auth.login.denied", {"provider": EMAIL_PASSWORD, "reason": reason}
    )


async def _login_email_password(session: AsyncSession, payload: LoginRequest) -> dict:
    """Verify an email/password credential and issue a session.

    Unknown email, unknown password, and OIDC-only accounts all return the
    same generic 401 so the endpoint does not reveal which accounts exist.
    """
    user = await users.get_user_by_email(session, payload.email or "")
    if user is None or user.password_hash is None:
        await audit.record_audit_event(
            session, None, "auth.login.denied", {"provider": EMAIL_PASSWORD}
        )
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if user.locked_until is not None and _as_aware_utc(user.locked_until) > _datetime.now(timezone.utc):
        await audit.record_audit_event(
            session, user.id, "auth.login.denied", {"provider": EMAIL_PASSWORD, "reason": "locked"}
        )
        raise HTTPException(status_code=423, detail="Account temporarily locked. Try again later.")

    if not passwords.verify_password(payload.password or "", user.password_hash):
        await _register_failed_attempt(session, user, "bad_password")
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    # Rehash transparently when the configured scrypt cost has been raised.
    if not passwords.password_hash_is_current(user.password_hash):
        user.password_hash = passwords.hash_password(payload.password or "")
        user.password_updated_at = _datetime.now(timezone.utc)
        await session.commit()

    if user.mfa_enabled:
        if payload.totp is None:
            raise HTTPException(status_code=401, detail="MFA verification required.")
        secret = decrypt(user.mfa_secret_enc) if user.mfa_secret_enc else None
        if secret is None or not verify_totp_code(
            secret, payload.totp, drift=settings.mfa_totp_drift
        ):
            await _register_failed_attempt(session, user, "mfa_failed")
            raise HTTPException(status_code=401, detail="Invalid MFA code.")

    user.failed_login_count = 0
    user.locked_until = None
    await session.commit()

    token = auth.create_token(user.provider_sub, ttl=settings.auth_session_ttl)
    _, refresh_plaintext = await auth.create_refresh_token(
        session, user, ttl_seconds=settings.auth_refresh_token_ttl
    )
    await audit.record_audit_event(
        session, user.id, "auth.login", {"provider": EMAIL_PASSWORD}
    )
    return {
        "token": token,
        "token_type": "Bearer",
        "expiresIn": settings.auth_session_ttl,
        "subject": user.provider_sub,
        "provider": EMAIL_PASSWORD,
        "refreshToken": refresh_plaintext,
        "refreshTokenExpiresIn": settings.auth_refresh_token_ttl,
    }


@router.post("/logout", response_model=LogoutResponse)
async def logout(payload: LoginRequest, request: Request, session: Annotated[AsyncSession, Depends(get_session)]):
    if payload.token is not None:
        row = None
        try:
            row = await auth.verify_refresh_token(
                session, payload.token, revoke_on_use=False
            )
        except Exception:
            row = None
        try:
            await auth.revoke_refresh_token(session, payload.token)
        except Exception:
            pass
        if row is not None:
            await audit.record_audit_event(
                session, row.subject_id, "auth.logout", {"credential": "refresh_token"}
            )
        return LogoutResponse(success=True, detail="Session revoked")

    tok = auth.bearer_token(request.headers.get("Authorization"))
    claims = auth.verify_token(tok) if tok else None
    if claims is not None:
        await auth.revoke_claims(session, claims)
        user = await auth.get_user_by_provider_sub(session, str(claims.get("sub", "")))
        await audit.record_audit_event(
            session, user.id if user else None, "auth.logout", {}
        )
        return LogoutResponse(success=True, detail="Session revoked")
    return LogoutResponse(success=False, detail="No active session")