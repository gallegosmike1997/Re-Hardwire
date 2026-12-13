"""Conversation history endpoints, scoped to the verified session subject."""
from __future__ import annotations

from typing import Annotated, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.storage import audit
from app.core.storage import history as store
from app.services import analytics, auth

router = APIRouter(tags=["history"])


class StoredMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"] = "user"
    content: str = Field(default="", max_length=8000)
    created_at: Optional[str] = Field(default=None, max_length=50)


class HistoryCreate(BaseModel):
    """Body for ``POST /api/history`` - mirrors ``Omit<HistoryEntry, 'id'>``."""

    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    session_id: Optional[str] = Field(default=None, alias="sessionId", max_length=100)
    messages: List[StoredMessage] = Field(default_factory=list, max_length=400)
    created_at: Optional[str] = Field(default=None, alias="createdAt", max_length=50)
    protocol_used: Optional[str] = Field(default=None, alias="protocolUsed", max_length=100)


@router.get("")
async def list_sessions(
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
    sessionId: Optional[str] = Query(default=None, max_length=100),
) -> List[dict]:
    """List the caller's stored sessions, newest first, optionally filtered."""
    return await store.list_history(db, ctx.user.id, sessionId)


@router.post("")
async def create_session(
    payload: HistoryCreate,
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> dict:
    """Persist a session for the caller and return the stored record."""
    record = await store.save_history(
        db, ctx.user.id, payload.model_dump(by_alias=True)
    )
    analytics.record_event(
        "history.save",
        {"sessionId": record["sessionId"], "messages_count": len(record["messages"])},
    )
    # Business audit trail (review package issue 7): outcome metadata only —
    # message counts, never message content.
    await audit.record_audit_event(
        db,
        ctx.user.id,
        "history.save",
        {"messages_count": len(record["messages"])},
    )
    return record


@router.get("/{entry_id}")
async def read_session(
    entry_id: str,
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> dict:
    """Fetch a single stored session owned by the caller."""
    record = await store.get_history(db, ctx.user.id, entry_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return record


@router.delete("/{entry_id}")
async def delete_session(
    entry_id: str,
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> dict:
    """Delete a stored session owned by the caller."""
    if not await store.delete_history(db, ctx.user.id, entry_id):
        raise HTTPException(status_code=404, detail="Session not found")
    analytics.record_event("history.delete", {"id": entry_id[:12]})
    await audit.record_audit_event(
        db, ctx.user.id, "history.delete", {"id": entry_id[:12]}
    )
    return {"deleted": True, "id": entry_id}
