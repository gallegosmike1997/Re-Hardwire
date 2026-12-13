"""Business audit events — closes the review package issue 7 residual.

Auth/session events were already audited; profile and history edits now
append audit rows too, with outcome metadata only (field names, message
counts) and never profile values or message content.
"""
from __future__ import annotations

import asyncio

from sqlalchemy import select


def _audit_actions() -> set[str]:
    # Imported inside the helper: the client fixture patches
    # database.async_session per-test, so a module-level import would bind
    # the original (unpatched) factory.
    from app.core.database import async_session
    from app.core.models import AuditEvent

    async def _run() -> set[str]:
        async with async_session() as db:
            result = await db.execute(select(AuditEvent.action))
            return set(result.scalars().all())

    return asyncio.run(_run())


def test_profile_and_history_edits_are_audited(client, auth_headers):
    updated = client.put("/api/profile", json={"name": "Tester"}, headers=auth_headers)
    assert updated.status_code == 200, updated.text

    saved = client.post(
        "/api/history",
        headers=auth_headers,
        json={"sessionId": "audit_thread", "messages": [{"role": "user", "content": "hello"}]},
    )
    assert saved.status_code == 200, saved.text

    actions = _audit_actions()
    assert "profile.update" in actions
    assert "history.save" in actions


def test_audit_details_stay_metadata_only(client, auth_headers):
    from app.core.database import async_session
    from app.core.encryption import unseal
    from app.core.models import AuditEvent

    sensitive = "very-private-value"
    assert client.put("/api/profile", json={"name": sensitive}, headers=auth_headers).status_code == 200

    async def _details() -> list[str]:
        async with async_session() as db:
            result = await db.execute(
                select(AuditEvent.details_enc).where(AuditEvent.action == "profile.update")
            )
            return [unseal(row[0]) or "" for row in result.all()]

    sealed_details = asyncio.run(_details())
    assert sealed_details, "expected a profile.update audit row"
    assert all(sensitive not in detail for detail in sealed_details)
    assert all("name" in detail for detail in sealed_details)
