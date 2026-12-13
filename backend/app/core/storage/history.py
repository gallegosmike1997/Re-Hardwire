"""Conversation history persistence on the relational store.

Rows live in ``history_entries``, scoped to one ``subject_id`` (the users.id
of the verified session). Records match the ``HistoryEntry`` interface in
``frontend/lib/api.ts``::

    { id, sessionId, messages: [{ role, content, created_at }],
      createdAt, protocolUsed }

Message transcripts are sealed through :mod:`app.core.encryption`
(encrypted when FIELD_ENCRYPTION_KEY is set).
"""
from __future__ import annotations

import json
import uuid as uuid_module
from datetime import datetime, timezone
from typing import Any, List, Optional
from uuid import UUID

from sqlalchemy import delete as sa_delete
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.encryption import seal, unseal
from app.core.models import HistoryEntry
from app.core.storage.rls import set_subject_scope


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _record_to_dict(row: HistoryEntry) -> dict:
    messages: List[dict] = []
    try:
        decoded = unseal(row.messages_enc)
        if decoded:
            loaded = json.loads(decoded)
            if isinstance(loaded, list):
                messages = loaded
    except ValueError:
        messages = []

    return {
        "id": str(row.id),
        "sessionId": row.session_id,
        "messages": messages,
        "createdAt": row.created_at.isoformat() if row.created_at else "",
        "protocolUsed": row.protocol_used,
    }


def _parse_entry_id(entry_id: str) -> UUID | None:
    try:
        return uuid_module.UUID(str(entry_id))
    except (ValueError, TypeError, AttributeError):
        return None


def _normalise_messages(messages: Optional[List[dict]]) -> List[dict]:
    """Coerce stored messages into ``{role, content, created_at}`` shape."""
    normalised: List[dict] = []
    for message in messages or []:
        if not isinstance(message, dict):
            continue
        normalised.append(
            {
                "role": str(message.get("role", "user")),
                "content": str(message.get("content", "")),
                "created_at": message.get("created_at")
                or _now().isoformat(),
            }
        )
    return normalised


async def list_history(
    db: AsyncSession, user_id: UUID, session_id: Optional[str] = None
) -> List[dict]:
    """Return the subject's stored sessions, newest first, optionally filtered."""
    await set_subject_scope(db, user_id)
    query = (
        select(HistoryEntry)
        .where(HistoryEntry.subject_id == user_id)
        .order_by(HistoryEntry.created_at.desc(), HistoryEntry.id.desc())
        .limit(settings.history_limit)
    )
    if session_id:
        query = query.where(HistoryEntry.session_id == session_id)
    result = await db.execute(query)
    return [_record_to_dict(row) for row in result.scalars().all()]


async def get_history(db: AsyncSession, user_id: UUID, entry_id: str) -> Optional[dict]:
    """Return a single session by its record id within the subject's rows."""
    parsed = _parse_entry_id(entry_id)
    if parsed is None:
        return None
    await set_subject_scope(db, user_id)
    result = await db.execute(
        select(HistoryEntry).where(
            HistoryEntry.subject_id == user_id,
            HistoryEntry.id == parsed,
        )
    )
    row = result.scalar_one_or_none()
    return _record_to_dict(row) if row is not None else None


async def save_history(db: AsyncSession, user_id: UUID, session: dict) -> dict:
    """Persist a session for ``subject``, assigning an id and timestamps."""
    await set_subject_scope(db, user_id)
    record_id: UUID | None = None
    if session.get("id"):
        record_id = _parse_entry_id(session["id"])

    row: Optional[HistoryEntry] = None
    if record_id is not None:
        result = await db.execute(
            select(HistoryEntry).where(
                HistoryEntry.subject_id == user_id,
                HistoryEntry.id == record_id,
            )
        )
        row = result.scalar_one_or_none()

    messages = _normalise_messages(session.get("messages"))
    if row is None:
        row = HistoryEntry(
            subject_id=user_id,
            session_id=session.get("sessionId") or f"thread_{uuid_module.uuid4().hex[:12]}",
            messages_enc=seal(json.dumps(messages, ensure_ascii=False)),
            protocol_used=session.get("protocolUsed"),
            created_at=_parse_created_at(session.get("createdAt")) or _now(),
        )
        db.add(row)
    else:
        row.session_id = session.get("sessionId") or row.session_id
        row.messages_enc = seal(json.dumps(messages, ensure_ascii=False))
        row.protocol_used = session.get("protocolUsed") or row.protocol_used

    await db.commit()
    await set_subject_scope(db, user_id)
    await db.refresh(row)
    return _record_to_dict(row)


def _parse_created_at(value: Any) -> Optional[datetime]:
    """Accept a client-supplied ISO timestamp; reject anything else."""
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


async def delete_history(db: AsyncSession, user_id: UUID, entry_id: str) -> bool:
    """Remove a session from the subject's rows. True when something was deleted."""
    parsed = _parse_entry_id(entry_id)
    if parsed is None:
        return False
    await set_subject_scope(db, user_id)
    result = await db.execute(
        sa_delete(HistoryEntry).where(
            HistoryEntry.subject_id == user_id,
            HistoryEntry.id == parsed,
        )
    )
    await db.commit()
    return (result.rowcount or 0) > 0


async def clear_history(db: AsyncSession, user_id: UUID) -> None:
    """Remove every stored session for the subject."""
    await set_subject_scope(db, user_id)
    await db.execute(sa_delete(HistoryEntry).where(HistoryEntry.subject_id == user_id))
    await db.commit()
