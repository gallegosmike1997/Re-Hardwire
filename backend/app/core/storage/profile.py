"""User profile persistence on the relational store.

Rows live in ``profiles``, scoped to one ``subject_id`` (the users.id of the
verified session). Response shape matches the ``UserProfile`` interface in
``frontend/lib/api.ts``::

    { id, name, email, preferences, permissions, createdAt }

``id`` equals the session subject so clients can correlate sessions without
a second identifier. Text fields are sealed through
:mod:`app.core.encryption` (encrypted when FIELD_ENCRYPTION_KEY is set).
"""
from __future__ import annotations

import json
from typing import Any, Dict, List
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.encryption import seal, unseal
from app.core.models import Profile
from app.core.storage.rls import set_subject_scope
from sqlalchemy import select


def default_profile(subject: str) -> dict:
    """The profile handed out on a fresh install for ``subject``."""
    return {
        "id": subject,
        "name": "Operator",
        "email": "operator@re-hardwire.local",
        "preferences": {
            "defaultProtocol": settings.default_protocol,
            "ttsEnabled": True,
            "voiceInput": True,
            "analyticsEnabled": True,
            "theme": "dark",
        },
        "permissions": list(settings.default_permissions),
        "createdAt": "",
    }


def _row_to_dict(row: Profile, subject: str) -> dict:
    preferences: Dict[str, Any] = {}
    try:
        decoded = unseal(row.preferences_enc)
        if decoded:
            loaded = json.loads(decoded)
            if isinstance(loaded, dict):
                preferences = loaded
    except ValueError:
        preferences = {}
    preferences = {**default_profile(subject)["preferences"], **preferences}

    permissions: List[str] = []
    try:
        decoded = unseal(row.permissions_enc)
        if decoded:
            loaded = json.loads(decoded)
            if isinstance(loaded, list):
                permissions = [str(item) for item in loaded]
    except ValueError:
        permissions = []

    return {
        "id": subject,
        "name": unseal(row.name_enc) or "Operator",
        "email": unseal(row.email_enc) or "operator@re-hardwire.local",
        "preferences": preferences,
        "permissions": permissions or list(settings.default_permissions),
        "createdAt": row.created_at.isoformat() if row.created_at else "",
    }


async def _select_profile(db: AsyncSession, user_id: UUID) -> Profile | None:
    await set_subject_scope(db, user_id)
    result = await db.execute(select(Profile).where(Profile.subject_id == user_id))
    return result.scalar_one_or_none()


async def load_profile(db: AsyncSession, user_id: UUID, subject: str) -> dict:
    """Load the stored profile for ``subject``, seeding a default when absent."""
    row = await _seed_row_if_missing(db, user_id)
    merged = _row_to_dict(row, subject)
    merged["id"] = subject  # Identity always comes from the verified token.
    return merged


async def save_profile(
    db: AsyncSession, user_id: UUID, subject: str, updates: Dict[str, Any]
) -> dict:
    """Merge ``updates`` into the stored profile for ``subject`` and persist it."""
    current = await load_profile(db, user_id, subject)
    row = await _select_profile(db, user_id)
    assert row is not None  # load_profile seeds the row when missing.

    for key in ("name", "email"):
        if updates.get(key) is not None:
            current[key] = updates[key]
            setattr(row, f"{key}_enc", seal(str(updates[key])))

    if isinstance(updates.get("preferences"), dict):
        current["preferences"] = {**current["preferences"], **updates["preferences"]}
        row.preferences_enc = seal(json.dumps(current["preferences"], ensure_ascii=False))

    if isinstance(updates.get("permissions"), list):
        current["permissions"] = _unique(updates["permissions"])
        row.permissions_enc = seal(json.dumps(current["permissions"]))

    await db.commit()
    return current


async def _seed_row_if_missing(db: AsyncSession, user_id: UUID) -> Profile:
    """Return the stored row for ``user_id``, creating a blank one when absent."""
    row = await _select_profile(db, user_id)
    if row is None:
        row = Profile(subject_id=user_id)
        db.add(row)
        await db.commit()
        await set_subject_scope(db, user_id)
        await db.refresh(row)
    return row


async def reset_profile(db: AsyncSession, user_id: UUID, subject: str) -> dict:
    """Restore the default profile for ``subject``."""
    row = await _seed_row_if_missing(db, user_id)
    defaults = default_profile(subject)
    row.name_enc = seal("Operator")
    row.email_enc = seal("operator@re-hardwire.local")
    row.preferences_enc = seal(json.dumps(defaults["preferences"], ensure_ascii=False))
    row.permissions_enc = seal(json.dumps(defaults["permissions"]))
    await db.commit()
    await set_subject_scope(db, user_id)
    await db.refresh(row)
    profile = _row_to_dict(row, subject)
    profile["id"] = subject
    return profile


def _unique(values: List[Any]) -> List[str]:
    seen: List[str] = []
    for value in values:
        text = str(value)
        if text and text not in seen:
            seen.append(text)
    return seen
