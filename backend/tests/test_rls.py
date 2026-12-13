"""Row-level security scoping (review package issue 8).

The test database is SQLite, which has no row-level security, so these
tests cover the app-side seams: the scope helper is a safe no-op off
PostgreSQL, the scoped storage paths keep isolating subjects through their
app-layer filters, and the migration declares its PostgreSQL-only guard and
policy set. Actual policy enforcement needs a PostgreSQL instance and is
verified at deployment review, not here.
"""
from __future__ import annotations

import asyncio
import uuid
from pathlib import Path

from sqlalchemy import text

from app.core.storage.rls import set_subject_scope

MIGRATION_PATH = (
    Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0007_rls_policies.py"
)


def test_set_subject_scope_is_noop_off_postgresql(client):
    """The helper must not disturb SQLite sessions (development and tests)."""

    # conftest patches database.async_session per-test, so import it inside
    # the test body to receive the isolated session factory.
    from app.core.database import async_session

    async def _run() -> None:
        async with async_session() as db:
            await set_subject_scope(db, uuid.uuid4())
            # Any statement after the (skipped) scope call still works.
            await db.execute(text("SELECT 1"))

    asyncio.run(_run())


def test_scoped_storage_stays_subject_isolated(client, auth_headers, second_auth_headers):
    """Data saved under one subject never appears under another."""
    saved = client.post(
        "/api/history",
        headers=auth_headers,
        json={
            "sessionId": "rls_thread",
            "messages": [{"role": "user", "content": "note for subject A"}],
        },
    )
    assert saved.status_code == 200, saved.text

    other = client.get("/api/history", headers=second_auth_headers)
    assert other.status_code == 200
    assert all(entry.get("sessionId") != "rls_thread" for entry in other.json())

    mine = client.get("/api/history", headers=auth_headers)
    assert mine.status_code == 200
    assert any(entry.get("sessionId") == "rls_thread" for entry in mine.json())


def test_migration_guards_and_policies():
    """The migration only applies policies on PostgreSQL and covers the
    encrypted-data tables."""
    source = MIGRATION_PATH.read_text(encoding="utf-8")
    assert 'dialect.name == "postgresql"' in source
    for fragment in (
        "ENABLE ROW LEVEL SECURITY",
        "FORCE ROW LEVEL SECURITY",
        '_FULL_TABLES = ("profiles", "history_entries")',
        "CREATE POLICY subject_isolation_{table} ON {table} ",
        "CREATE POLICY audit_insert_any ON audit_events FOR INSERT WITH CHECK (true)",
        "CREATE POLICY audit_subject_read ON audit_events FOR SELECT ",
    ):
        assert fragment in source, fragment
