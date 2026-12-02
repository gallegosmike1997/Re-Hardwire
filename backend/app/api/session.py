"""Session endpoints.

``POST /api/session`` mints a fresh anonymous subject (a ``users`` row) and
token; ``POST /api/session/refresh`` re-issues for the same subject while the
old token is inside its expiry grace window, and revokes the presented token
when the replacement is issued. Neither endpoint reads or writes personal
data beyond the subject identifier.
"""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.services import analytics, auth

router = APIRouter(tags=["session"])


class RefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(..., min_length=1, max_length=4096)


class SessionResponse(BaseModel):
    token: str
    #: One-time rotating refresh token (hashed server-side). Send it as the
    #: ``token`` field of ``POST /api/session/refresh`` to rotate the session.
    refreshToken: str
    refreshTokenExpiresIn: int
    subject: str
    expiresIn: int


@router.post("", response_model=SessionResponse)
async def create_session(db: Annotated[AsyncSession, Depends(get_session)]) -> SessionResponse:
    """Create a new anonymous device session backed by a user row."""
    session = await auth.create_anonymous_session(db)
    analytics.record_event("session.create", {})
    return SessionResponse(**session)


@router.post("/refresh", response_model=SessionResponse)
async def refresh(payload: RefreshRequest, db: Annotated[AsyncSession, Depends(get_session)]) -> SessionResponse:
    """Exchange an existing (possibly briefly expired) token for a new one."""
    session = await auth.refresh_session(db, payload.token)
    if session is None:
        raise HTTPException(
            status_code=401,
            detail="The session token is invalid or expired beyond the refresh window.",
        )
    return SessionResponse(**session)


@router.get("/whoami")
def whoami(ctx: auth.SessionContext = Depends(auth.require_session)) -> dict:
    """Return the verified subject for the presented token."""
    return {"subject": auth.subject_of(ctx)}
