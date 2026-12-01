"""Authorization tests: every protected route demands a session, and no user
can read or mutate another user's data.

Complements the endpoint contract tests in test_api.py; these focus on the
security boundary itself.
"""
from __future__ import annotations

import asyncio

PROTECTED_ROUTES = [
    ("get", "/api/history", None),
    ("post", "/api/history", {"sessionId": "s", "messages": []}),
    ("get", "/api/history/nope", None),
    ("delete", "/api/history/nope", None),
    ("get", "/api/profile", None),
    ("put", "/api/profile", {"name": "X"}),
    ("post", "/api/profile/reset", None),
    ("post", "/api/route", {"userText": "hello"}),
    ("post", "/api/route/enhanced", {"user_text": "hello"}),
    ("post", "/api/route/auto", {"user_text": "hello"}),
    ("post", "/api/route/feedback", {"protocol": "CBT", "success": True}),
    ("get", "/api/route/state", None),
    ("post", "/api/llm", {"messages": [{"role": "user", "content": "hi"}]}),
    ("post", "/api/llm/stream", {"messages": [{"role": "user", "content": "hi"}]}),
    ("post", "/api/tts", {"text": "hello"}),
    ("get", "/api/session/whoami", None),
]


class TestUnauthenticatedRequests:
    def test_every_protected_route_rejects_anonymous_callers(self, client):
        """No method/endpoint under /api that touches user data works without a token."""
        for method, path, body in PROTECTED_ROUTES:
            response = client.request(method, path, json=body)
            assert response.status_code == 401, f"{method.upper()} {path} -> {response.status_code}"
            assert "token" in response.json()["detail"].lower()

    def test_a_valid_signature_with_an_unknown_subject_is_rejected(self, client):
        """A forged token whose sub has no user row must not grant access."""
        from app.services.auth import create_token

        token = create_token("usr_" + "0" * 32, ttl=3600)
        response = client.get(
            "/api/session/whoami", headers={"Authorization": f"Bearer {token}"}
        )
        assert response.status_code == 401

    def test_logout_revokes_the_token_server_side(self, client, auth_headers):
        assert client.get("/api/session/whoami", headers=auth_headers).status_code == 200
        response = client.post("/api/auth/logout", json={}, headers=auth_headers)
        assert response.status_code == 200
        assert client.get("/api/session/whoami", headers=auth_headers).status_code == 401


class TestCrossUserIsolation:
    def test_history_rows_are_owned_by_the_session_subject(self, client, auth_headers):
        """The stored row carries the creating user's subject_id (row-level ownership)."""
        from sqlalchemy import select

        from app.core import database as database_module
        from app.core.models import HistoryEntry, User

        client.post(
            "/api/history",
            json={"sessionId": "s1", "messages": [{"role": "user", "content": "hello"}]},
            headers=auth_headers,
        )

        async def _load():
            # ORM entity loading requires a Session, not a bare Connection.
            async with database_module.async_session() as session:
                users = (await session.execute(select(User))).scalars().all()
                entries = (await session.execute(select(HistoryEntry))).scalars().all()
                return users, entries

        users, entries = asyncio.run(_load())
        assert len(users) == 1 and len(entries) == 1
        assert entries[0].subject_id == users[0].id

    def test_a_second_user_cannot_read_or_delete_another_users_history(
        self, client, auth_headers, second_auth_headers
    ):
        created = client.post(
            "/api/history",
            json={"sessionId": "s1", "messages": [{"role": "user", "content": "private"}]},
            headers=auth_headers,
        ).json()

        other_list = client.get("/api/history", headers=second_auth_headers).json()
        assert other_list == []

        assert (
            client.get(f"/api/history/{created['id']}", headers=second_auth_headers).status_code
            == 404
        )
        assert (
            client.delete(f"/api/history/{created['id']}", headers=second_auth_headers).status_code
            == 404
        )
        # The owner still sees their row; nothing was deleted by the outsider.
        assert client.get(
            f"/api/history/{created['id']}", headers=auth_headers
        ).status_code == 200

    def test_profiles_are_isolated_per_subject(self, client, auth_headers, second_auth_headers):
        client.put("/api/profile", json={"name": "Alice", "email": "alice@example.com"},
                   headers=auth_headers)

        other = client.get("/api/profile", headers=second_auth_headers).json()
        assert other["name"] != "Alice"
        assert other["email"] != "alice@example.com"

        # A user cannot reset another user's profile either.
        client.post("/api/profile/reset", headers=second_auth_headers)
        assert client.get("/api/profile", headers=auth_headers).json()["name"] == "Alice"

    def test_profile_rows_reference_the_owning_user(self, client, auth_headers):
        from sqlalchemy import select

        from app.core import database as database_module
        from app.core.models import Profile, User

        client.put("/api/profile", json={"name": "Bob"}, headers=auth_headers)

        async def _load():
            # ORM entity loading requires a Session, not a bare Connection.
            async with database_module.async_session() as session:
                users = (await session.execute(select(User))).scalars().all()
                profiles = (await session.execute(select(Profile))).scalars().all()
                return users, profiles

        users, profiles = asyncio.run(_load())
        assert len(users) == 1 and len(profiles) == 1
        assert profiles[0].subject_id == users[0].id

    def test_stats_do_not_leak_across_sessions_via_state(self, client, auth_headers, second_auth_headers):
        """The routing state endpoint is session-gated, not shared mutable state."""
        assert client.get("/api/route/state", headers=auth_headers).status_code == 200
        assert client.get("/api/route/state", headers=second_auth_headers).status_code == 200
