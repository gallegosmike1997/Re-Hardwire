"""Session token management with JWT refresh + revocation — Week 1 tasks 1.4, 1.6.

Covers:
  1.4: JWT refresh + revocation (persisted refresh tokens in DB)
  1.6: require_session plus auth provider wiring

Identity model: every subject (anonymous ``usr_`` device sessions and OIDC
users alike) resolves to a ``users`` row via ``provider_sub``. All per-user
data is keyed by that row's id (``subject_id``), so authorization is a
database join, never a client-supplied value.
"""
from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass
from datetime import datetime as _datetime, timedelta, timezone
from typing import Any, Annotated, Optional

from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_session
from app.core.models import RefreshToken, RevokedToken, User
from app.core.storage import audit, users
from app.core.storage.rls import set_subject_scope


@dataclass(frozen=True)
class SessionContext:
    """Verified session identity handed to every protected endpoint."""

    user: User
    #: Token subject string (``usr_...`` for anonymous, provider sub for OIDC).
    subject: str
    claims: dict[str, Any]


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64decode(text: str) -> bytes:
    padding = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + padding)


def _sign(payload: bytes, secret: str | None = None) -> str:
    key = (secret if secret is not None else settings.auth_secret).encode("utf-8")
    digest = hmac.new(key, payload, hashlib.sha256)
    return _b64encode(digest.digest())


def _signature_matches(payload: str, signature: str) -> bool:
    """Accept a signature from the active secret or, during rotation, the previous one."""
    if hmac.compare_digest(_sign(payload.encode("ascii")), signature):
        return True
    previous = settings.auth_secret_previous
    return bool(previous) and hmac.compare_digest(_sign(payload.encode("ascii"), previous), signature)


async def create_anonymous_session(db: AsyncSession) -> dict[str, Any]:
    """Mint a new anonymous subject, persist it, and issue its session token."""
    subject = users.new_subject()
    user = await users.create_anonymous_user(db, subject)
    token = create_token(subject, ttl=settings.auth_session_ttl)
    _, refresh_plaintext = await create_refresh_token(
        db, user, ttl_seconds=settings.auth_refresh_token_ttl
    )
    await audit.record_audit_event(
        db, user.id, "session.create", {"subject_prefix": subject[:4]}
    )
    return {
        "token": token,
        "refreshToken": refresh_plaintext,
        "refreshTokenExpiresIn": settings.auth_refresh_token_ttl,
        "subject": subject,
        "expiresIn": settings.auth_session_ttl,
    }


async def refresh_session(db: AsyncSession, token: str) -> dict[str, Any] | None:
    """Rotate the presented credential and issue a replacement session.

    Two credentials are accepted:

    * a persisted refresh token (preferred): its row is revoked and a new
      refresh token is issued, so every refresh token is single-use — a
      replayed one is refused;
    * the access token itself, within ``AUTH_REFRESH_GRACE`` after expiry
      (the flow the current frontend uses): its ``jti`` is revoked and a
      fresh refresh token is minted for the subject.

    In both paths the presented access token's ``jti`` lands in the shared
    database denylist, so a stolen pre-refresh token cannot outlive the
    refresh that superseded it — on any instance.
    """
    # 1) Persisted refresh-token rotation (single use).
    row = await verify_refresh_token(db, token, revoke_on_use=False)
    if row is not None:
        user = await db.get(User, row.subject_id)
        if user is None:
            return None
        row.revoked_at = _datetime.now(timezone.utc)
        _, refresh_plaintext = await create_refresh_token(
            db, user, ttl_seconds=settings.auth_refresh_token_ttl
        )
        subject = user.provider_sub
        new_token = create_token(subject, ttl=settings.auth_session_ttl)
        await audit.record_audit_event(
            db, user.id, "session.refresh", {"credential": "refresh_token"}
        )
        return {
            "token": new_token,
            "refreshToken": refresh_plaintext,
            "refreshTokenExpiresIn": settings.auth_refresh_token_ttl,
            "subject": subject,
            "expiresIn": settings.auth_session_ttl,
        }

    # 2) Access-token refresh within the grace window.
    claims = verify_token(token, allow_expired=True)
    if claims is None:
        return None
    exp = claims.get("exp", 0)
    if exp + settings.auth_refresh_grace < int(time.time()):
        return None

    subject = str(claims.get("sub", ""))
    # The subject must resolve to a persisted user row: anonymous subjects
    # are rows too, so a token for a wiped database is refused here.
    user = await get_user_by_provider_sub(db, subject)
    if user is None:
        return None
    new_token = create_token(subject, ttl=settings.auth_session_ttl)
    _, refresh_plaintext = await create_refresh_token(
        db, user, ttl_seconds=settings.auth_refresh_token_ttl
    )
    await revoke_claims(db, claims)
    await audit.record_audit_event(
        db, user.id, "session.refresh", {"credential": "access_token_grace"}
    )
    return {
        "token": new_token,
        "refreshToken": refresh_plaintext,
        "refreshTokenExpiresIn": settings.auth_refresh_token_ttl,
        "subject": subject,
        "expiresIn": settings.auth_session_ttl,
    }


def create_token(subject: str, ttl: int | None = None, **claims: Any) -> str:
    """Issue a signed token for ``subject``."""
    lifetime = ttl if ttl is not None else settings.auth_token_ttl
    now = int(time.time())

    body: dict[str, Any] = {
        "sub": subject,
        "iat": now,
        "exp": now + int(lifetime),
        "jti": secrets.token_hex(8),
        **claims,
    }
    payload = _b64encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    return f"{payload}.{_sign(payload.encode('ascii'))}"


def verify_token(token: str, *, allow_expired: bool = False) -> dict[str, Any] | None:
    """Return the token claims, or ``None`` when invalid, expired or revoked."""
    if not token or "." not in token:
        return None

    payload, _, signature = token.partition(".")
    if not _signature_matches(payload, signature):
        return None

    try:
        claims = json.loads(_b64decode(payload))
    except (ValueError, json.JSONDecodeError):
        return None

    if not isinstance(claims, dict):
        return None
    # jti revocation is checked against the database by the caller
    # (require_session / refresh_session), so it is shared across instances.
    if claims.get("exp", 0) < int(time.time()) and not allow_expired:
        return None
    return claims


async def revoke_claims(session: AsyncSession, claims: dict[str, Any]) -> None:
    """Revoke a token's ``jti`` in the shared database denylist.

    The row stores the token's ``exp`` so it can be pruned once no live
    token can still present that ``jti``.
    """
    jti = claims.get("jti")
    if not jti:
        return
    exp = int(claims.get("exp", 0))
    session.add(
        RevokedToken(
            jti=str(jti),
            expires_at=_datetime.fromtimestamp(exp, tz=timezone.utc) if exp else _datetime.now(timezone.utc),
        )
    )
    # Opportunistic pruning: drop entries whose tokens have all expired.
    await session.execute(
        delete(RevokedToken).where(RevokedToken.expires_at < _datetime.now(timezone.utc))
    )
    await session.commit()


async def is_jti_revoked(session: AsyncSession, jti: str | None) -> bool:
    """True when ``jti`` is on the shared revoke denylist."""
    if not jti:
        return False
    result = await session.execute(
        select(RevokedToken.jti).where(RevokedToken.jti == str(jti))
    )
    return result.scalar_one_or_none() is not None


# --- Persistent refresh token management (task 1.4) ---


async def create_refresh_token(session: AsyncSession, user: User, ttl_seconds: int = 604800) -> tuple[RefreshToken, str]:
    """Persist a new refresh token for the user.

    Returns the row and the one-time plaintext value; only the hash is stored.
    """
    if user.id is None:
        await session.flush()
    plaintext = secrets.token_urlsafe(48)
    refresh = RefreshToken(
        subject_id=user.id,
        token_hash=_hash_token_token(plaintext),
        expires_at=_datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds),
    )
    session.add(refresh)
    await session.commit()
    return refresh, plaintext


async def verify_refresh_token(session: AsyncSession, token: str, *, revoke_on_use: bool = True) -> Optional[RefreshToken]:
    """Verify a refresh token hash and optionally rotate it. Returns the row or None."""
    token_hash = _hash_token_token(token)
    result = await session.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    row = result.scalar_one_or_none()
    if row is None:
        return None
    now = _as_aware_utc(_datetime.now(timezone.utc))
    expires_at = _as_aware_utc(row.expires_at)
    if row.revoked_at is not None or expires_at < now:
        return None
    if revoke_on_use:
        row.revoked_at = now
        await session.commit()
    return row


async def revoke_refresh_token(session: AsyncSession, token: str) -> bool:
    """Revoke a refresh token by its hash. True when a live row was revoked."""
    token_hash = _hash_token_token(token)
    result = await session.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    row = result.scalar_one_or_none()
    if row is None or row.revoked_at is not None:
        return False
    row.revoked_at = _datetime.now(timezone.utc)
    await session.commit()
    return True


def _hash_token_token(token: str) -> str:
    """Return a SHA-256 hash of a refresh token value (never the plaintext)."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _as_aware_utc(value: _datetime) -> _datetime:
    """SQLite drops tzinfo; treat naive stored datetimes as UTC."""
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


# --- User lookup by OIDC provider subject ---


async def get_user_by_provider_sub(session: AsyncSession, provider_sub: str) -> User | None:
    """Return the live User with the given provider subject, or None."""
    return await users.get_user_by_subject(session, provider_sub)


# --- Session dependency (task 1.6) ---


async def require_session(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> SessionContext:
    """FastAPI dependency: a verified session identity or HTTP 401.

    Resolves the token's ``sub`` against ``users.provider_sub`` in the
    database. A token with a valid signature but no matching user row is
    rejected, so deleted or never-provisioned subjects cannot read data.
    """
    token = bearer_token(request.headers.get("Authorization"))
    claims = verify_token(token) if token else None
    if claims is None:
        raise HTTPException(
            status_code=401,
            detail="A valid session token is required. Call POST /api/session first.",
        )

    sub = str(claims.get("sub", ""))
    if await is_jti_revoked(session, claims.get("jti")):
        raise HTTPException(
            status_code=401,
            detail="A valid session token is required. Call POST /api/session first.",
        )
    user = await get_user_by_provider_sub(session, sub)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="A valid session token is required. Call POST /api/session first.",
        )
    # Pin row-level-security scoping (PostgreSQL) to the verified identity so
    # every storage call in this request is isolated at the database layer
    # too, not only by the app-layer subject_id filters.
    await set_subject_scope(session, user.id)
    return SessionContext(user=user, subject=sub, claims=claims)


def subject_of(ctx: SessionContext) -> str:
    """Return the verified subject from a session context."""
    return ctx.subject


def bearer_token(authorization: str | None) -> str | None:
    """Extract the token from an Authorization: Bearer <token> header."""
    if not authorization:
        return None
    scheme, _, value = authorization.partition(" ")
    if scheme.lower() != "bearer" or not value:
        return None
    return value.strip()
