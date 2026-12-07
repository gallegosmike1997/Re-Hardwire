"""Production-hardening tests for review package issues 1-7.

Covers: signed expiring /audio URLs, the shared DB-backed rate limiter and
its AbuseRecord trail, audit_events written for session/auth lifecycle
events, the MFA settings-mutation removal, and the production plaintext-row
guard.
"""
from __future__ import annotations

import asyncio
import time
import uuid

import pytest


def _filename(audio_url: str) -> str:
    return audio_url.rsplit("/", 1)[-1].split("?")[0]


class TestSignedAudioUrls:
    def test_tts_returns_a_signed_expiring_url(self, client, auth_headers):
        response = client.post(
            "/api/tts", json={"text": "breathe in, breathe out"}, headers=auth_headers
        )
        assert response.status_code == 200, response.text
        url = response.json()["audioUrl"]
        assert url.startswith("/audio/")
        assert "exp=" in url and "sig=" in url

    def test_signed_url_serves_the_file(self, client, auth_headers):
        url = client.post(
            "/api/tts", json={"text": "hello"}, headers=auth_headers
        ).json()["audioUrl"]
        served = client.get(url)
        assert served.status_code == 200, served.text
        assert served.content[:4] == b"RIFF"

    def test_unsigned_audio_path_is_refused(self, client, auth_headers):
        url = client.post(
            "/api/tts", json={"text": "hello"}, headers=auth_headers
        ).json()["audioUrl"]
        unsigned = "/audio/" + _filename(url)
        assert client.get(unsigned).status_code == 403

    def test_tampered_signature_is_refused(self, client, auth_headers):
        url = client.post(
            "/api/tts", json={"text": "hello"}, headers=auth_headers
        ).json()["audioUrl"]
        forged = url[:-2] + ("00" if not url.endswith("00") else "11")
        assert client.get(forged).status_code == 403

    def test_expired_signature_is_refused(self, client, auth_headers, monkeypatch):
        from app.core import config as config_module
        from app.core.audio_signing import sign_audio_url

        original_ttl = config_module.settings.audio_url_ttl
        monkeypatch.setattr(config_module.settings, "audio_url_ttl", -10, raising=False)
        stale = sign_audio_url("0" * 32 + ".wav")
        monkeypatch.setattr(config_module.settings, "audio_url_ttl", original_ttl, raising=False)
        assert client.get(stale).status_code == 403


class TestSharedRateLimitTrail:
    def test_limited_client_gets_an_abuse_record(self, client, auth_headers):
        payload = {"messages": [{"role": "user", "content": "hello"}]}
        for _ in range(60):
            assert client.post("/api/llm", json=payload, headers=auth_headers).status_code == 200
        assert client.post("/api/llm", json=payload, headers=auth_headers).status_code == 429

        from sqlalchemy import select

        from app.core import database as database_module
        from app.core.models import AbuseRecord, RateLimitHit

        async def _check():
            async with database_module.async_session() as session:
                hits = (
                    await session.execute(select(RateLimitHit.id))
                ).scalars().all()
                abuse = (
                    await session.execute(select(AbuseRecord))
                ).scalars().all()
                return hits, abuse

        hits, abuse = asyncio.run(_check())
        assert len(hits) >= 61
        assert len(abuse) == 1
        assert abuse[0].failed_attempts >= 1
        assert abuse[0].client_ip.startswith("testclient-")


class TestAuditTrail:
    def test_session_create_refresh_logout_write_audit_events(self, client):
        created = client.post("/api/session").json()
        refreshed = client.post("/api/session/refresh", json={"token": created["token"]})
        assert refreshed.status_code == 200, refreshed.text
        client.post(
            "/api/auth/logout",
            json={"token": created["refreshToken"]},
            headers={"Authorization": f"Bearer {refreshed.json()['token']}"},
        )

        from sqlalchemy import select

        from app.core import database as database_module
        from app.core.models import AuditEvent

        async def _actions():
            async with database_module.async_session() as session:
                rows = (
                    await session.execute(select(AuditEvent.action).order_by(AuditEvent.created_at))
                ).scalars().all()
                return rows

        actions = asyncio.run(_actions())
        assert "session.create" in actions
        assert "session.refresh" in actions
        assert "auth.logout" in actions

    def test_audit_details_are_sealed_or_empty(self, client):
        client.post("/api/session")
        from sqlalchemy import select

        from app.core import database as database_module
        from app.core.models import AuditEvent

        async def _details():
            async with database_module.async_session() as session:
                return (
                    await session.execute(select(AuditEvent.details_enc))
                ).scalars().all()

        for value in asyncio.run(_details()):
            # Details always pass through seal(): readable plain: in
            # development, enc:v1: when FIELD_ENCRYPTION_KEY is set —
            # never raw JSON or PII outside the storage convention.
            assert value is None or value.startswith(("plain:", "enc:v1:"))


class TestMfaSecretIsolation:
    def test_get_or_create_secret_does_not_mutate_settings(self):
        from app.core import config as config_module
        from app.services import mfa

        original = config_module.settings.mfa_secret
        first = mfa.get_or_create_secret()
        second = mfa.get_or_create_secret()
        if not original:
            assert first != second
        assert config_module.settings.mfa_secret == original


class TestPlaintextRowGuard:
    def test_plain_rows_block_production_startup(self, client):
        from sqlalchemy import text

        from app.core import database as database_module

        async def _seed_and_check():
            async with database_module.async_session() as session:
                await session.execute(
                    text(
                        "INSERT INTO users (id, provider_sub, mfa_enabled, created_at, updated_at) "
                        "VALUES (:id, :sub, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                    ),
                    {"id": str(uuid.uuid4()), "sub": "usr_plaintextguard"},
                )
                await session.execute(
                    text(
                        "INSERT INTO profiles (id, subject_id, name_enc, created_at, updated_at) "
                        "VALUES (:id, (SELECT id FROM users WHERE provider_sub = 'usr_plaintextguard'), "
                        "'plain:Alice', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                    ),
                    {"id": str(uuid.uuid4())},
                )
                await session.commit()
            await database_module.assert_no_plaintext_rows()

        with pytest.raises(RuntimeError, match="plain:"):
            asyncio.run(_seed_and_check())

    def test_encrypted_rows_pass_the_guard(self, client, auth_headers):
        from app.core import database as database_module

        asyncio.run(database_module.assert_no_plaintext_rows())
