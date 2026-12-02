"""MFA/TOTP endpoints — Week 1 task 1.5.

Enrollment and verification of multi-factor authentication. Every endpoint
operates on the *authenticated* user only: an attacker with a valid session
can manage their own MFA and nothing else.
"""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_session
from app.core.encryption import decrypt, encrypt
from app.services import auth
from app.services.mfa import (
    create_provisioning_uri,
    generate_backup_codes,
    get_or_create_secret,
    verify_totp_code,
)

router = APIRouter(prefix="/mfa", tags=["mfa"])


class MFASetupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    setup_code: str | None = Field(default=None, description="TOTP code for enrollment")


class MFAVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(..., min_length=6, max_length=6)
    method: str = Field(default="totp", description="Verification method (totp)")


class MFAResponse(BaseModel):
    secret: str
    qr_uri: str
    QRImageDataURI: str = ""
    backup_codes: list[str] = []
    totp_drift: int = 4


class MFAVerifyResponse(BaseModel):
    success: bool
    detail: str = ""


class BackupCodeResponse(BaseModel):
    success: bool
    used_codes: list[str] = []
    remaining: int = 0


@router.post("/enroll", response_model=MFAResponse)
async def enroll_mfa(
    payload: MFASetupRequest,
    session: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
):
    """Enroll a new MFA device for the authenticated user."""
    user = ctx.user

    if user.mfa_enabled:
        raise HTTPException(status_code=400, detail="MFA is already enabled for this user")

    # Generate secret
    secret = get_or_create_secret()

    # Create provisioning URI
    identifier = user.email or ctx.subject
    qr_uri = create_provisioning_uri(identifier, secret, settings.mfa_issuer)

    # Generate backup codes
    backup_codes = []
    if settings.mfa_allow_backup_codes:
        backup_codes = generate_backup_codes(count=10)
        user.mfa_backup_codes_enc = _encrypt_or_503("|".join(backup_codes))

    # Store secret (encrypted)
    user.mfa_secret_enc = _encrypt_or_503(secret)
    user.mfa_qr_enc = _encrypt_or_503(qr_uri)
    user.mfa_enabled_at = _utcnow()

    await session.commit()

    # If setup_code provided, verify it
    if payload.setup_code:
        if verify_totp_code(secret, payload.setup_code, drift=settings.mfa_totp_drift):
            user.mfa_enabled = True
            user.mfa_verified_at = _utcnow()
            await session.commit()
            return MFAResponse(
                secret=secret,
                qr_uri=qr_uri,
                backup_codes=backup_codes,
                totp_drift=settings.mfa_totp_drift,
            )
        raise HTTPException(status_code=400, detail="Setup code verification failed")

    return MFAResponse(
        secret=secret,
        qr_uri=qr_uri,
        QRImageDataURI="",
        backup_codes=backup_codes,
        totp_drift=settings.mfa_totp_drift,
    )


@router.post("/verify", response_model=MFAVerifyResponse)
async def verify_mfa(
    payload: MFAVerifyRequest,
    session: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
):
    """Verify a TOTP code for the authenticated user."""
    user = ctx.user

    if not user.mfa_enabled:
        raise HTTPException(status_code=400, detail="MFA is not enabled for this user")

    if user.mfa_secret_enc is None:
        raise HTTPException(status_code=400, detail="MFA secret not found")

    secret = decrypt(user.mfa_secret_enc)
    if secret is None:
        raise HTTPException(status_code=400, detail="Failed to decrypt MFA secret")

    if verify_totp_code(secret, payload.code, drift=settings.mfa_totp_drift):
        user.mfa_verified_at = _utcnow()
        await session.commit()
        return MFAVerifyResponse(success=True, detail="MFA verified")
    raise HTTPException(status_code=400, detail="Invalid MFA code")


@router.post("/backup-codes", response_model=BackupCodeResponse)
async def generate_backup_codes_endpoint(
    session: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
):
    """Invalidate and return new backup codes for the authenticated user."""
    user = ctx.user

    if not user.mfa_enabled:
        raise HTTPException(status_code=400, detail="MFA is not enabled for this user")

    if user.mfa_backup_codes_enc is None:
        raise HTTPException(status_code=400, detail="Backup codes not generated")

    encrypted = decrypt(user.mfa_backup_codes_enc)
    if encrypted is None:
        raise HTTPException(status_code=400, detail="Failed to decrypt backup codes")

    old_codes = encrypted.split("|")

    # Generate new codes
    new_codes = generate_backup_codes(count=10)
    user.mfa_backup_codes_enc = encrypt("|".join(new_codes))

    await session.commit()

    return BackupCodeResponse(
        success=True,
        used_codes=old_codes,
        remaining=len(new_codes),
    )


@router.post("/disable")
async def disable_mfa(
    session: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
):
    """Disable MFA for the current authenticated user."""
    user = ctx.user
    user.mfa_enabled = False
    user.mfa_secret_enc = None
    user.mfa_qr_enc = None
    user.mfa_backup_codes_enc = None
    user.mfa_enabled_at = None
    user.mfa_verified_at = None
    await session.commit()
    return {"success": True, "detail": "MFA disabled"}


def _utcnow():
    import datetime as _dt

    return _dt.datetime.now(_dt.timezone.utc)


def _encrypt_or_503(plaintext: str) -> str:
    """Encrypt a field or explain why MFA cannot be provisioned."""
    try:
        return encrypt(plaintext)
    except ValueError as exc:
        raise HTTPException(
            status_code=503,
            detail="MFA storage requires FIELD_ENCRYPTION_KEY to be configured.",
        ) from exc
