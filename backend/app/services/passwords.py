"""Password hashing for email/password authentication.

Uses :func:`hashlib.scrypt` (OpenSSL-backed, memory-hard) so no new
dependency is introduced. The serialized format records the parameters used
at hash time, so they can be raised later without invalidating stored
hashes:

    scrypt$<n>$<r>$<p>$<salt b64>$<digest b64>

Verification is constant-time via :func:`hmac.compare_digest`.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os

from app.core.config import settings

_SALT_BYTES = 16
_DIGEST_BYTES = 32


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.b64decode(text.encode("ascii"))


def hash_password(password: str) -> str:
    """Hash ``password`` with scrypt using the configured parameters."""
    n = settings.password_scrypt_n
    r = settings.password_scrypt_r
    p = settings.password_scrypt_p
    salt = os.urandom(_SALT_BYTES)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=_DIGEST_BYTES)
    return f"scrypt${n}${r}${p}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str | None) -> bool:
    """Return True when ``password`` matches the stored scrypt hash."""
    if not stored:
        return False
    try:
        scheme, n, r, p, salt_b64, digest_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        digest = hashlib.scrypt(
            password.encode("utf-8"),
            salt=_unb64(salt_b64),
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=_DIGEST_BYTES,
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest, _unb64(digest_b64))


def password_hash_is_current(stored: str | None) -> bool:
    """True when the stored hash used the currently configured parameters.

    Lets a login path rehash with stronger parameters when the configured
    cost has been raised since the hash was written.
    """
    if not stored:
        return False
    parts = stored.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False
    try:
        return (
            int(parts[1]) == settings.password_scrypt_n
            and int(parts[2]) == settings.password_scrypt_r
            and int(parts[3]) == settings.password_scrypt_p
        )
    except ValueError:
        return False
