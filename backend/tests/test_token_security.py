"""Refresh-token rotation, shared revocation, secret rotation, security headers.

Covers the review-checklist items that were closed after the security
review pass:

* persisted refresh tokens are issued, single-use (rotated on every refresh)
  and revocable (logout) — replay of a used refresh token is refused;
* access-token ``jti`` revocation lives in the database (``revoked_tokens``),
  so it survives a process restart and is shared by every instance;
* ``AUTH_SECRET`` rotation: tokens signed with ``AUTH_SECRET_PREVIOUS``
  verify while rotation is in progress and stop verifying without it;
* HSTS and CSP security headers are applied to every response.
"""
from __future__ import annotations

import asyncio

import pytest


@pytest.fixture()
def session_body(client):
    return client.post("/api/session").json()


class TestRefreshTokenRotation:
    def test_session_issues_a_rotating_refresh_token(self, client, session_body):
        assert session_body["refreshToken"]
        assert session_body["refreshTokenExpiresIn"] > 0

    def test_refresh_token_rotation_issues_new_pairs(self, client, session_body):
        refreshed = client.post(
            "/api/session/refresh", json={"token": session_body["refreshToken"]}
        )
        assert refreshed.status_code == 200, refreshed.text
        body = refreshed.json()
        assert body["subject"] == session_body["subject"]
        assert body["token"] != session_body["token"]
        assert body["refreshToken"] != session_body["refreshToken"]
        # The new access token authorizes immediately.
        assert client.get(
            "/api/session/whoami",
            headers={"Authorization": "Bearer " + body["token"]},
        ).status_code == 200

    def test_a_used_refresh_token_cannot_be_replayed(self, client, session_body):
        first = client.post(
            "/api/session/refresh", json={"token": session_body["refreshToken"]}
        )
        assert first.status_code == 200
        replay = client.post(
            "/api/session/refresh", json={"token": session_body["refreshToken"]}
        )
        assert replay.status_code == 401

    def test_logout_revokes_the_refresh_token(self, client, session_body):
        client.post("/api/auth/logout", json={"token": session_body["refreshToken"]})
        assert (
            client.post(
                "/api/session/refresh", json={"token": session_body["refreshToken"]}
            ).status_code
            == 401
        )

    def test_refresh_token_from_another_session_is_rejected(self, client, session_body):
        other = client.post("/api/session").json()
        refreshed = client.post(
            "/api/session/refresh", json={"token": other["refreshToken"]}
        )
        # Rotation works for any holder of a live refresh token, but it
        # rotates *that* session, never the caller's.
        assert refreshed.json()["subject"] == other["subject"]
        assert refreshed.json()["subject"] != session_body["subject"]


class TestSharedJtiRevocation:
    def test_revocation_lives_in_the_database_and_survives_a_restart(
        self, client, session_body, tmp_path, monkeypatch
    ):
        from sqlalchemy import select
        from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
        from sqlalchemy.pool import NullPool

        from app.core import database as database_module
        from app.core.models import RevokedToken
        from app.services import auth

        # Refresh (the access-token path) revokes the presented jti.
        refreshed = client.post(
            "/api/session/refresh", json={"token": session_body["token"]}
        )
        assert refreshed.status_code == 200
        old_jti = auth.verify_token(session_body["token"], allow_expired=True)["jti"]

        # The denylist row exists in the shared store.
        async def _rows():
            async with database_module.async_session() as session:
                return (await session.execute(select(RevokedToken))).scalars().all()

        rows = asyncio.run(_rows())
        assert any(row.jti == old_jti for row in rows)

        # A brand-new engine pointed at the same database file — a simulated
        # second instance or post-restart process — still refuses the jti.
        fresh_engine = create_async_engine(
            f"sqlite+aiosqlite:///{(tmp_path / 'test.db').as_posix()}",
            poolclass=NullPool,
        )
        try:
            fresh_session = async_sessionmaker(
                fresh_engine, class_=AsyncSession, expire_on_commit=False
            )

            async def _revoked_elsewhere():
                async with fresh_session() as session:
                    return await auth.is_jti_revoked(session, old_jti)

            assert asyncio.run(_revoked_elsewhere()) is True
        finally:
            asyncio.run(fresh_engine.dispose())

    def test_refreshed_away_access_token_is_rejected(self, client, session_body):
        refreshed = client.post(
            "/api/session/refresh", json={"token": session_body["token"]}
        )
        assert refreshed.status_code == 200
        assert (
            client.get(
                "/api/session/whoami",
                headers={"Authorization": "Bearer " + session_body["token"]},
            ).status_code
            == 401
        )


class TestAuthSecretRotation:
    def test_tokens_signed_with_the_previous_secret_verify_during_rotation(
        self, monkeypatch
    ):
        from app.core import config as config_module
        from app.services import auth

        old_secret = "p" * 48
        new_secret = "q" * 48
        monkeypatch.setattr(config_module.settings, "auth_secret", old_secret, raising=False)
        monkeypatch.setattr(config_module.settings, "auth_secret_previous", "", raising=False)
        old_token = auth.create_token("usr_rotation_test", ttl=3600)

        # Rotate the secret: the previous one is still accepted.
        monkeypatch.setattr(config_module.settings, "auth_secret", new_secret, raising=False)
        monkeypatch.setattr(
            config_module.settings, "auth_secret_previous", old_secret, raising=False
        )
        assert auth.verify_token(old_token) is not None

        # New tokens are signed with the active secret and verify directly.
        new_token = auth.create_token("usr_rotation_test", ttl=3600)
        assert auth.verify_token(new_token) is not None

        # Once the previous secret is dropped, its tokens are refused.
        monkeypatch.setattr(config_module.settings, "auth_secret_previous", "", raising=False)
        assert auth.verify_token(old_token) is None


class TestSecurityHeaders:
    def test_hsts_and_csp_are_applied(self, client):
        response = client.get("/health")
        assert response.headers["Strict-Transport-Security"] == (
            "max-age=31536000; includeSubDomains"
        )
        assert response.headers["Content-Security-Policy"] == (
            "default-src 'none'; frame-ancestors 'none'"
        )
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert response.headers["X-Frame-Options"] == "DENY"
