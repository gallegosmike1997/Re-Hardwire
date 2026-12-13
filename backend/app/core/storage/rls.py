"""Row-Level Security subject scoping (review package issue 8).

On PostgreSQL, migration 0007 enables (and forces) row-level security on the
subject-scoped tables. The policies compare ``subject_id`` against the
``app.subject_id`` custom GUC, which this module pins to the verified
session's user id for the current transaction. When the GUC is unset the
policies match nothing, so an app-layer bug that forgets its ``WHERE
subject_id`` filter fails closed (no rows) instead of returning another
subject's data.

SQLite — local development and tests — has no row-level security; the
helper is a no-op there and the app-layer filters remain the enforcement.
"""
from __future__ import annotations

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def set_subject_scope(db: AsyncSession, subject_id: UUID) -> None:
    """Pin row-level-security scoping to ``subject_id`` for this transaction.

    Uses a transaction-local ``set_config(..., true)``: every caller must
    invoke this again after a commit ends the transaction and drops the
    setting. Call it immediately before any statement sequence that touches
    a subject-scoped table, including the ``db.refresh`` that follows a
    commit.
    """
    if db.get_bind().dialect.name != "postgresql":
        return
    await db.execute(
        text("SELECT set_config('app.subject_id', :subject_id, true)"),
        {"subject_id": str(subject_id)},
    )
