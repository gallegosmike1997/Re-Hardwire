"""LLM conversation endpoints."""
from __future__ import annotations

import asyncio
import json
from typing import Annotated, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.llm.client import ProviderError, stream_llm_response
from app.core.llm.streaming import stream_reply
from app.core.routing.engine import route_text
from app.core.database import get_session
from app.core.storage import profile as profile_store
from app.services import analytics, auth

router = APIRouter(tags=["llm"])


class LLMMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Callers may provide conversation turns, but never their own system prompt.
    role: Literal["user", "assistant"] = "user"
    content: str = Field(default="", max_length=4000)
    created_at: Optional[str] = Field(default=None, max_length=50)


class LLMRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    messages: List[LLMMessage] = Field(default_factory=list, max_length=40)
    protocol: Optional[str] = Field(default=None, max_length=100)
    coaching_context: List[str] = Field(default_factory=list, max_length=3)
    model: Optional[str] = Field(default=None, max_length=120, pattern=r"^[A-Za-z0-9._:/-]+$")
    provider: Optional[str] = Field(default=None, max_length=30)

    @field_validator("provider")
    @classmethod
    def validate_provider(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        supported = {"local", "openai", "ollama", "gemma"}
        configured = {item.strip().lower() for item in settings.llm_provider_options}
        provider = value.strip().lower()
        if provider not in supported or provider not in configured:
            raise ValueError("provider is not enabled by the backend")
        return provider

    @field_validator("coaching_context")
    @classmethod
    def bound_coaching_context(cls, entries: List[str]) -> List[str]:
        return [" ".join(entry.split())[:240] for entry in entries if entry.strip()]


def _latest_user_text(payload: LLMRequest) -> str:
    """Require a fresh user turn before generating any assistant reply."""
    if not payload.messages or payload.messages[-1].role != "user":
        raise HTTPException(status_code=422, detail="The latest message must be from the user")
    text = payload.messages[-1].content.strip()
    if not text:
        raise HTTPException(status_code=422, detail="A nonempty user message is required")
    return text


class LLMResponse(BaseModel):
    content: str
    protocol: Optional[str] = None
    confidence: Optional[float] = None
    tags: Optional[List[str]] = None
    emotionalState: Optional[str] = None
    nextAction: Optional[str] = None


@router.post("", response_model=LLMResponse)
async def generate(
    payload: LLMRequest,
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
) -> LLMResponse:
    """Produce the coach reply for a conversation.

    The last user turn is routed first so the reply is grounded in the current
    protocol, emotional read and next action, then personalised from the
    caller's own stored profile.
    """
    last_user = _latest_user_text(payload)

    decision = route_text(last_user, payload.protocol)
    profile = await profile_store.load_profile(db, ctx.user.id, ctx.subject)
    if payload.coaching_context:
        profile = {**profile, "recent_wins": payload.coaching_context}

    try:
        # The provider call is blocking I/O; keep it off the event loop.
        content = await asyncio.to_thread(
            stream_llm_response,
            [message.model_dump() for message in payload.messages],
            protocol=decision.protocol,
            emotional_state=decision.emotional_state,
            next_action=decision.next_action,
            profile=profile,
            provider=payload.provider,
            model=payload.model,
        )
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from None

    analytics.record_event(
        "llm",
        {
            "protocol": decision.protocol,
            "confidence": decision.confidence,
            "emotionalState": decision.emotional_state,
        },
    )

    return LLMResponse(
        content=content,
        protocol=decision.protocol,
        confidence=decision.confidence,
        tags=decision.tags,
        emotionalState=decision.emotional_state,
        nextAction=decision.next_action,
    )


@router.post("/stream")
async def generate_stream(
    payload: LLMRequest,
    db: Annotated[AsyncSession, Depends(get_session)],
    ctx: auth.SessionContext = Depends(auth.require_session),
):
    """NDJSON: route, delta*, done OR error. Disconnect cancels upstream I/O."""
    last_user = _latest_user_text(payload)

    decision = route_text(last_user, payload.protocol)
    profile = await profile_store.load_profile(db, ctx.user.id, ctx.subject)
    if payload.coaching_context:
        profile = {**profile, "recent_wins": payload.coaching_context}
    route = {"protocol": decision.protocol, "confidence": decision.confidence,
             "tags": decision.tags, "emotionalState": decision.emotional_state,
             "nextAction": decision.next_action}

    def event(kind, **values):
        return json.dumps({"type": kind, **values}) + "\n"

    async def events():
        yield event("route", route=route)
        try:
            async for content in stream_reply(
                [m.model_dump() for m in payload.messages], decision.protocol,
                decision.emotional_state, decision.next_action, profile,
                provider=payload.provider, model=payload.model,
            ):
                yield event("delta", content=content)
        except ProviderError as exc:
            yield event("error", error=str(exc))
            return
        yield event("done")

    return StreamingResponse(events(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
