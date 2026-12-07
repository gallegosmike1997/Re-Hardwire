"""AuditEvent persistence (review package issue 7).

Authentication and session lifecycle events are written to the shared
``audit_events`` table in addition to the JSON analytics counters. Details
are PII-redacted (subject identifiers and provider names only — never
emails, tokens, or message content) and stored sealed.
"""
from __future__ import annotations

import json
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.encryption import seal
from app.core.models import AuditEvent


async def record_audit_event(
    session: AsyncSession,
    subject_id: uuid.UUID | None,
    action: str,
    details: dict | None = None,
) -> None:
    """Append one immutable audit row and commit.

    ``details`` must already be free of PII: callers pass provider names,
    token lifetimes, and outcome flags only.
    """
    row = AuditEvent(
        subject_id=subject_id,
        action=action,
        details_enc=seal(json.dumps(details)) if details else None,
    )
    session.add(row)
    await session.commit()
