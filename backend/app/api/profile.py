"""User profile endpoints, scoped to the verified session subject."""
from __future__ import annotations

import json
from typing import Annotated, Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.storage import audit
from app.core.storage import profile as store
from app.services import analytics, auth

router = APIRouter(tags=["profile"])


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, max_length=100)
    email: Optional[str] = Field(default=None, max_length=254)
    preferences: Optional[Dict[str, Any]] = Field(default=None, max_length=30)
    permissions: Optional[List[str]] = Field(default=None, max_length=20)

    @field_validator("preferences")
    @classmethod
    def bound_preferences(cls, value):
        if value is None:
            return value
        try:
            size = len(json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8"))
        except (TypeError, ValueError):
            raise ValueError("preferences must contain valid JSON values") from None
        if size > 8192:
            raise ValueError("preferences is too large")
        return value

    @field_validator("permissions")
    @classmethod
    def validate_permissions(cls, value):
        if value is None:
            return value
        supported = {"chat", "history", "tts", "analytics", "voice_input"}
        if any(len(permission) > 50 or permission not in supported for permission in value):
            raise ValueError("permissions contains an unsupported capability")
        return value


@router.get("")
async def get_profile(
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> Dict[str, Any]:
    """Return the caller's profile, seeding a default on first call."""
    return await store.load_profile(db, ctx.user.id, ctx.subject)


@router.put("")
async def update_profile(
    payload: ProfileUpdate,
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> Dict[str, Any]:
    """Merge partial updates into the caller's profile and return the result."""
    updates = payload.model_dump(exclude_unset=True)
    merged = await store.save_profile(db, ctx.user.id, ctx.subject, updates)
    analytics.record_event("profile.update", {"keys": sorted(updates.keys())})
    # Business audit trail (review package issue 7): field names only, never
    # the values, so no profile content reaches the audit log.
    await audit.record_audit_event(
        db, ctx.user.id, "profile.update", {"keys": sorted(updates.keys())}
    )
    return merged


@router.post("/reset")
async def reset_profile(
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> Dict[str, Any]:
    """Restore the caller's default profile."""
    profile = await store.reset_profile(db, ctx.user.id, ctx.subject)
    analytics.record_event("profile.reset", {})
    await audit.record_audit_event(db, ctx.user.id, "profile.reset", {})
    return profile