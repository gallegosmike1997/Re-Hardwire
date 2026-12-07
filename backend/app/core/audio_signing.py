"""Signed, expiring access to generated /audio files (review issue 2).

TTS output is user-supplied content, so the former unauthenticated static
mount (possession of an unguessable URL granted access forever) is replaced
by HMAC-signed URLs with an expiry. ``synthesize`` appends ``exp`` and
``sig`` query parameters; the ``SignedAudioStatic`` ASGI wrapper around the
static mount refuses missing, stale, or forged signatures with 403.

The signature key is the session signing secret with a domain separator, so
audio URLs cannot be minted from, or replayed as, session tokens.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import time
from urllib.parse import quote

from starlette.staticfiles import StaticFiles
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import settings

_AUDIO_DOMAIN = "re-hardwire:audio-url:v1"
_NAME_RE = re.compile(r"[0-9a-f]{32}\.wav")
_SIGNATURE_RE = re.compile(r"[0-9a-f]{64}")


def _sign(filename: str, expiry: int) -> str:
    message = f"{_AUDIO_DOMAIN}:{filename}:{expiry}".encode("utf-8")
    digest = hmac.new(settings.auth_secret.encode("utf-8"), message, hashlib.sha256)
    return digest.hexdigest()


def sign_audio_url(filename: str) -> str:
    """Return a signed, expiring ``/audio`` URL for ``filename``."""
    expiry = int(time.time()) + settings.audio_url_ttl
    return f"/audio/{quote(filename)}?exp={expiry}&sig={_sign(filename, expiry)}"


def verify_audio_signature(filename: str, expiry: str | None, signature: str | None) -> bool:
    """True when ``filename`` may still be served for this signed URL."""
    if not filename or not _NAME_RE.fullmatch(filename):
        return False
    if not expiry or not signature or not _SIGNATURE_RE.fullmatch(signature):
        return False
    if not expiry.isdigit():
        return False
    expiry_int = int(expiry)
    if expiry_int < int(time.time()):
        return False
    return hmac.compare_digest(_sign(filename, expiry_int), signature)


class SignedAudioStatic:
    """ASGI wrapper that gates the static /audio mount behind signed URLs.

    The underlying ``StaticFiles`` instance is (re)built lazily from
    ``settings.audio_dir`` so the served directory follows configuration
    changes (tests point it at a per-test temporary directory).
    """

    def __init__(self) -> None:
        self._static: StaticFiles | None = None
        self._bound_dir: str | None = None

    def _delegate(self) -> StaticFiles:
        directory = str(settings.audio_dir)
        if self._static is None or self._bound_dir != directory:
            self._static = StaticFiles(directory=directory)
            self._bound_dir = directory
        return self._static

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope.get("type") == "http":
            path = scope.get("path", "")
            filename = path.rsplit("/", 1)[-1]
            query = scope.get("query_string", b"").decode("latin-1")
            params = dict(
                part.split("=", 1) for part in query.split("&") if "=" in part
            )
            if not verify_audio_signature(filename, params.get("exp"), params.get("sig")):
                body = b'{"detail":"This audio link is invalid or has expired."}'
                await send(
                    {
                        "type": "http.response.start",
                        "status": 403,
                        "headers": [
                            (b"content-type", b"application/json"),
                            (b"content-length", str(len(body)).encode("ascii")),
                            (b"cache-control", b"no-store"),
                        ],
                    }
                )
                await send({"type": "http.response.body", "body": body})
                return
        await self._delegate()(scope, receive, send)
