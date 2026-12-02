"""User identity resolution for sessions.

Every authenticated subject - anonymous device sessions and OIDC users
alike - corresponds to a row in ``users`` keyed by ``provider_sub``. All
per-user rows (profiles, history, refresh tokens) reference that row's
``subject_id``, so ownership is enforced against the database instead of a
filesystem path.

Legacy ``data/history.json`` / ``data/profile.json`` files and the
``data/users/<subject>/`` tree from the JSON prototype are no longer read;
see ``docs/REVIEW_PACKAGE.md`` for the migration note.
"""
from __future__ import annotations

import re
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.models import User

#: ``usr_`` followed by a uuid4 hex string; the only shape issued to
#: anonymous device sessions.
SUBJECT_RE = re.compile(r"usr_[0-9a-f]{32}")


def new_subject() -> str:
    """Mint a fresh anonymous subject identifier."""
    return f"usr_{uuid.uuid4().hex}"


def is_valid_subject(subject: object) -> bool:
    """Return True when ``subject`` has the anonymous session shape."""
    return isinstance(subject, str) and bool(SUBJECT_RE.fullmatch(subject))


async def get_user_by_subject(db: AsyncSession, subject: str) -> User | None:
    """Return the live (non-deleted) user for ``subject``, or None."""
    if not subject:
        return None
    result = await db.execute(
        select(User).where(User.provider_sub == subject, User.deleted_at.is_(None))
    )
    return result.scalar_one_or_none()


async def create_anonymous_user(db: AsyncSession, subject: str) -> User:
    """Persist a new anonymous device user for ``subject``."""
    user = User(provider_sub=subject, email=None, mfa_enabled=False)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user
