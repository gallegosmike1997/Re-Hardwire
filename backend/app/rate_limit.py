"""Shared rate limiting for LLM/route/TTS routes.

60 calls per minute per client key, enforced against the shared
``rate_limit_hits`` database table so the limit holds across every backend
instance behind a load balancer (review package issue 1).

Client identity is the socket peer address. When ``TRUST_PROXY_HEADERS`` is
enabled (i.e. the app is only reachable through a trusted reverse proxy),
the left-most ``X-Forwarded-For`` entry is used instead; enabling it when
clients can reach the app directly would let callers spoof their identity.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core import database as database_module
from app.core.config import settings
from app.services import analytics

_LIMITED_PREFIXES = ("/api/llm", "/api/route", "/api/tts")


def _client_key(scope: Scope) -> str:
    if settings.trust_proxy_headers:
        forwarded = next(
            (
                value.decode("latin-1").split(",")[0].strip()
                for name, value in scope.get("headers", [])
                if name.lower() in (b"x-forwarded-for", b"x-real-ip")
            ),
            None,
        )
        if forwarded:
            return forwarded[:100]
    client = scope.get("client")
    return client[0] if client else "unknown"


def _route_prefix(path: str) -> str:
    for prefix in _LIMITED_PREFIXES:
        if path.startswith(prefix):
            return prefix
    return path[:100]


class RateLimitMiddleware:
    LIMIT = 60
    WINDOW_SECONDS = 60.0

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    def reset(self) -> None:
        """No-op retained for tests; hits live in the shared database.

        Each test run points the app at a fresh database, so no cross-test
        state can leak through the limiter itself.
        """

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        path = scope.get("path", "")
        if scope.get("type") != "http" or not path.startswith(_LIMITED_PREFIXES):
            await self.app(scope, receive, send)
            return

        allowed = True
        try:
            allowed = await self._count_and_check(scope)
        except Exception:
            # Fail open on limiter storage failures: rate limiting must not
            # take the API down. The analytics event makes the outage visible.
            analytics.record_event("rate_limit.storage_error", {"path": path})

        if allowed:
            await self.app(scope, receive, send)
            return

        await self._record_abuse(scope)
        response = JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Slow down and try again in a minute."},
            headers={"Retry-After": "60", "Cache-Control": "no-store"},
        )
        await response(scope, receive, send)

    async def _count_and_check(self, scope: Scope) -> bool:
        """Insert this request's hit and check the shared window count."""
        from app.core.models import RateLimitHit

        client_key = _client_key(scope)
        route_prefix = _route_prefix(scope.get("path", ""))
        window_start = datetime.now(timezone.utc) - timedelta(seconds=self.WINDOW_SECONDS)

        async with database_module.async_session() as session:
            session.add(
                RateLimitHit(
                    client_key=client_key,
                    route_prefix=route_prefix,
                )
            )
            await session.commit()
            count = await session.scalar(
                _count_statement().where(
                    RateLimitHit.client_key == client_key,
                    RateLimitHit.created_at >= window_start,
                )
            )
            # Opportunistic pruning: drop hits older than any live window.
            await session.execute(
                _delete_statement().where(RateLimitHit.created_at < window_start)
            )
            await session.commit()
        return count <= self.LIMIT

    async def _record_abuse(self, scope: Scope) -> None:
        """Best-effort AbuseRecord upsert when a client is limited."""
        from sqlalchemy import select

        from app.core.models import AbuseRecord

        client_ip = _client_key(scope)[:45]
        try:
            async with database_module.async_session() as session:
                row = (
                    await session.execute(
                        select(AbuseRecord).where(
                            AbuseRecord.client_ip == client_ip,
                            AbuseRecord.subject_id.is_(None),
                        )
                    )
                ).scalar_one_or_none()
                if row is None:
                    row = AbuseRecord(client_ip=client_ip, failed_attempts=0)
                    session.add(row)
                row.failed_attempts = (row.failed_attempts or 0) + 1
                await session.commit()
        except Exception:
            pass


def _count_statement():
    from sqlalchemy import func, select

    from app.core.models import RateLimitHit

    return select(func.count(RateLimitHit.id))


def _delete_statement():
    from sqlalchemy import delete

    from app.core.models import RateLimitHit

    return delete(RateLimitHit)
