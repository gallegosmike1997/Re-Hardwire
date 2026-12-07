"""Re-Hardwire FastAPI application entry point."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.auth import router as auth_router
from app.api.capabilities import router as capabilities_router
from app.api.history import router as history_router
from app.api.llm import router as llm_router
from app.api.mfa import router as mfa_router
from app.api.profile import router as profile_router
from app.api.route import router as route_router
from app.api.session import router as session_router
from app.api.tts import router as tts_router
from app.core.audio_signing import SignedAudioStatic
from app.core.config import settings
from app.core import encryption
from app.core.database import dispose_db, prepare_database
from app.rate_limit import RateLimitMiddleware
from app.services import analytics
from app.services.oidc import OIDCAuthProvider, init_oidc_provider

# Production stays disabled until the security review of the new auth and
# storage layers has passed. Operators who accept the documented open issues
# (docs/REVIEW_PACKAGE.md) can opt in explicitly with ALLOW_PRODUCTION_STARTUP.
if settings.app_env in {"prod", "production"}:
    problems: list[str] = []
    if not settings.allow_production_startup:
        raise RuntimeError(
            "Production startup is disabled pending security review. "
            "See docs/REVIEW_PACKAGE.md for the current state and open issues; "
            "set ALLOW_PRODUCTION_STARTUP=true to accept them explicitly."
        )
    if not settings.auth_secret_configured:
        problems.append(
            "AUTH_SECRET must be set to a stable secret of at least 32 characters "
            "(the per-process random development fallback breaks multi-worker auth)."
        )
    if not encryption.is_configured():
        problems.append(
            "FIELD_ENCRYPTION_KEY must be configured in production; without it "
            "profile, history and MFA fields are stored as plaintext."
        )
    if problems:
        raise RuntimeError("Production startup blocked: " + "; ".join(problems))
if "*" in settings.cors_origins:
    raise RuntimeError("CORS_ORIGINS must list explicit trusted origins; wildcard access is disabled.")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.ensure_dirs()
    await prepare_database()
    analytics.record_event("app.start", {"engine": settings.engine})
    try:
        provider = OIDCAuthProvider(
            name=settings.oidc_provider_name,
            issuer=settings.oidc_provider_issuer,
            client_id=settings.oidc_client_id,
            client_secret=settings.oidc_client_secret,
            authorization_endpoint=settings.oidc_auth_endpoint,
            token_endpoint=settings.oidc_token_endpoint,
            userinfo_endpoint=settings.oidc_userinfo_endpoint,
            jwks_uri=settings.oidc_jwks_uri,
            revoke_endpoint=settings.oidc_revocation_endpoint,
        )
        init_oidc_provider(provider)
        analytics.record_event("auth.oidc_provider", {"provider": settings.oidc_provider_name})
    except (TypeError, ValueError) as e:
        analytics.record_event("auth.oidc_provider", {"error": str(e)})
    yield
    await dispose_db()


class RequestBodyLimitMiddleware:
    """Reject /api bodies above 1 MiB (declared or streamed)."""

    MAX_BODY_BYTES = 1_048_576

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        path = scope.get("path", "")
        if scope.get("type") != "http" or not path.startswith("/api/"):
            await self.app(scope, receive, send)
            return
        content_length = next(
            (value for name, value in scope.get("headers", []) if name.lower() == b"content-length"),
            None,
        )
        if content_length is not None:
            try:
                if int(content_length) > self.MAX_BODY_BYTES:
                    await self._reject(send)
                    return
            except ValueError:
                pass
        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message.get("type") == "http.request":
                received += len(message.get("body", b""))
                if received > self.MAX_BODY_BYTES:
                    raise _RequestBodyTooLarge
            return message

        try:
            await self.app(scope, limited_receive, send)
        except _RequestBodyTooLarge:
            await self._reject(send)

    async def _reject(self, send: Send) -> None:
        body = b'{"detail":"Request body exceeds the 1 MiB limit."}'
        await send({"type": "http.response.start", "status": 413, "headers": [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode("ascii")),
            (b"cache-control", b"no-store"),
        ]})
        await send({"type": "http.response.body", "body": body})


class _RequestBodyTooLarge(Exception):
    pass


app = FastAPI(
    title=settings.app_name,
    description=settings.description,
    version=settings.version,
    lifespan=lifespan,
)

app.add_middleware(RequestBodyLimitMiddleware)
app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    if request.url.path.startswith(("/api/", "/audio/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# /audio is served only through signed, expiring URLs minted by /api/tts
# (review package issue 2); possession of an unsigned path is not enough.
app.mount("/audio", SignedAudioStatic(), name="audio")


@app.get("/health")
def health() -> dict:
    return {"status": "online", "engine": settings.engine}


@app.get("/api")
def api_index() -> dict:
    return {
        "engine": settings.engine,
        "version": settings.version,
        "endpoints": {
            "health": "/health",
            "route": "/api/route",
            "protocols": "/api/route/protocols",
            "stats": "/api/route/stats",
            "llm": "/api/llm",
            "tts": "/api/tts",
            "history": "/api/history",
            "profile": "/api/profile",
            "capabilities": "/api/v1/capabilities",
        },
    }


@app.get("/api/auth/providers")
def get_auth_providers() -> dict:
    """Discovery endpoint for the configured identity provider (no user data)."""
    return {
        "providers": [
            {
                "name": settings.oidc_provider_name,
                "issuer": settings.oidc_provider_issuer,
                "requires_config": not settings.oidc_client_id,
            }
        ]
    }


# Routers
app.include_router(route_router, prefix="/api/route")
app.include_router(llm_router, prefix="/api/llm")
app.include_router(tts_router, prefix="/api/tts")
app.include_router(history_router, prefix="/api/history")
app.include_router(profile_router, prefix="/api/profile")
app.include_router(auth_router, prefix="/api/auth")
app.include_router(mfa_router, prefix="/api/auth")
app.include_router(session_router, prefix="/api/session")
app.include_router(capabilities_router, prefix="/api/v1", tags=["v1 capabilities"])
