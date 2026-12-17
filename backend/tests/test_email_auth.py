"""Email/password registration and login — review package open issue 3.

Covers registration, session issuance, generic auth failures, lockout after
repeated bad passwords, transparent scrypt rehash, and MFA-gated login.
scrypt cost and the lockout threshold are lowered for speed.
"""
from __future__ import annotations

import base64
import os

import pytest

PASSWORD = "correct-horse-battery"


@pytest.fixture(autouse=True)
def fast_password_settings(monkeypatch):
    """Cheap scrypt parameters and a short lockout threshold for tests."""
    from app.core import config as config_module

    monkeypatch.setattr(config_module.settings, "password_scrypt_n", 1024, raising=False)
    monkeypatch.setattr(config_module.settings, "password_scrypt_r", 8, raising=False)
    monkeypatch.setattr(config_module.settings, "password_scrypt_p", 1, raising=False)
    monkeypatch.setattr(config_module.settings, "password_lockout_threshold", 3, raising=False)
    monkeypatch.setattr(config_module.settings, "password_lockout_seconds", 900, raising=False)


@pytest.fixture()
def encryption_key(monkeypatch):
    """A valid FIELD_ENCRYPTION_KEY for the MFA test's encrypted secret."""
    from app.core import encryption as encryption_module

    monkeypatch.setattr(
        encryption_module,
        "_MASTER_KEY_B64",
        base64.b64encode(os.urandom(32)).decode("ascii"),
        raising=False,
    )


def _register(client, email: str = "user@example.com", password: str = PASSWORD):
    return client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "provider": "email_password"},
    )


def _login(client, email: str = "user@example.com", password: str = PASSWORD, **extra):
    return client.post("/api/auth/login", json={"email": email, "password": password, **extra})


def test_register_email_password_returns_session(client):
    response = _register(client)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["provider"] == "email_password"
    assert body["subject"].startswith("eml_")
    assert body["token"]
    assert body["refreshToken"]
    whoami = client.get(
        "/api/session/whoami", headers={"Authorization": f"Bearer {body['token']}"}
    )
    assert whoami.status_code == 200
    assert whoami.json()["subject"] == body["subject"]


def test_register_rejects_duplicate_email(client):
    assert _register(client).status_code == 200
    duplicate = _register(client)
    assert duplicate.status_code == 409


def test_register_rejects_bad_input(client):
    assert _register(client, password="short").status_code == 422
    assert _register(client, email="not-an-email").status_code == 422


def test_login_success_and_refresh_rotation(client):
    registered = _register(client).json()
    response = _login(client)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["subject"] == registered["subject"]
    assert body["refreshToken"]
    refreshed = client.post("/api/session/refresh", json={"token": body["refreshToken"]})
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.json()["subject"] == registered["subject"]
    whoami = client.get(
        "/api/session/whoami", headers={"Authorization": f"Bearer {refreshed.json()['token']}"}
    )
    assert whoami.status_code == 200


def test_login_failures_are_generic(client):
    assert _register(client).status_code == 200
    unknown = _login(client, email="nobody@example.com")
    wrong = _login(client, password="wrong-password-here")
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json()["detail"] == wrong.json()["detail"] == "Invalid email or password."


def test_lockout_after_threshold(client, monkeypatch):
    from datetime import datetime, timezone

    from app.core import config as config_module
    from app.core.storage import users as users_storage

    assert _register(client).status_code == 200
    for _ in range(config_module.settings.password_lockout_threshold):
        assert _login(client, password="wrong-password-here").status_code == 401
    locked = _login(client)
    assert locked.status_code == 423

    # The lock is persisted on the user row and clears only after the window.
    import asyncio

    from app.core.database import async_session as session_factory

    async def _locked_until():
        async with session_factory() as db:
            user = await users_storage.get_user_by_email(db, "user@example.com")
            return user.locked_until

    locked_until = asyncio.run(_locked_until())
    assert locked_until is not None
    assert _as_aware(locked_until) > datetime.now(timezone.utc)


def _as_aware(value):
    from datetime import timezone

    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def test_successful_login_resets_failed_count(client):
    from app.core import config as config_module
    from app.core.database import async_session as session_factory
    from app.core.storage import users as users_storage
    import asyncio

    assert _register(client).status_code == 200
    assert _login(client, password="wrong-password-here").status_code == 401
    assert _login(client).status_code == 200

    async def _failed_count():
        async with session_factory() as db:
            user = await users_storage.get_user_by_email(db, "user@example.com")
            return user.failed_login_count, user.locked_until

    failed_count, locked_until = asyncio.run(_failed_count())
    assert failed_count == 0
    assert locked_until is None
    # A later single failure must not trip the (reset) threshold.
    assert _login(client, password="wrong-password-here").status_code == 401


def test_login_rehashes_when_cost_raised(client, monkeypatch):
    import asyncio

    from app.core import config as config_module
    from app.core.database import async_session as session_factory
    from app.core.storage import users as users_storage

    assert _register(client).status_code == 200
    monkeypatch.setattr(config_module.settings, "password_scrypt_n", 2048, raising=False)
    assert _login(client).status_code == 200

    async def _hash():
        async with session_factory() as db:
            user = await users_storage.get_user_by_email(db, "user@example.com")
            return user.password_hash

    stored = asyncio.run(_hash())
    assert stored.startswith("scrypt$2048$")


def test_login_mfa_required_and_accepted(client, monkeypatch, encryption_key):
    import pyotp

    from app.core import config as config_module

    # 160-bit base32 secret: pyotp >= 2.12 enforces NIST SP 800-63B's
    # 112-bit minimum at TOTP construction time.
    secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
    monkeypatch.setattr(config_module.settings, "mfa_secret", secret, raising=False)

    registered = _register(client).json()
    headers = {"Authorization": f"Bearer {registered['token']}"}
    enrolled = client.post(
        "/api/auth/mfa/enroll",
        json={"setup_code": pyotp.TOTP(secret).now()},
        headers=headers,
    )
    assert enrolled.status_code == 200, enrolled.text

    without_code = _login(client)
    assert without_code.status_code == 401
    assert "MFA" in without_code.json()["detail"]

    with_code = _login(client, totp=pyotp.TOTP(secret).now())
    assert with_code.status_code == 200, with_code.text
    assert with_code.json()["subject"] == registered["subject"]
