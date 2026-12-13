"""
Database session management for per-user encrypted storage.

Replaces the legacy JSON-file store with a relational database so that
per-user data can be isolated with row-level security and field-level
encryption. PostgreSQL is the production target; SQLite is supported for
local development and tests.

Configure via DATABASE_URL (e.g. postgresql+psycopg2://user:pass@host:5432/db
or sqlite+aiosqlite:///./data/dev.db).
"""
from __future__ import annotations

import os
from typing import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import StaticPool

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite+aiosqlite:///./data/dev.db",
)

#: `echo=True` in development to surface SQL; false in production.
SQL_ECHO = os.getenv("SQL_ECHO", "false").strip().lower() == "true"

_IS_MEMORY_SQLITE = DATABASE_URL.split(":")[0] == "sqlite" and ":memory:" in DATABASE_URL

_engine_kwargs: dict = {"echo": SQL_ECHO, "pool_pre_ping": True}
if _IS_MEMORY_SQLITE:
    # An in-memory SQLite database only exists per connection; a single
    # shared connection (plus its schema) keeps tests self-contained.
    _engine_kwargs["poolclass"] = StaticPool

engine = create_async_engine(DATABASE_URL, **_engine_kwargs)

#: Session factory — call `async_session()` to get an `AsyncSession`.
async_session = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy models."""


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency that yields a scoped async session."""
    async with async_session() as session:
        yield session


async def init_db() -> None:
    """Create all tables defined on `Base.metadata`.

    Intended for local dev and tests. Production uses Alembic migrations
    instead of create_all — see :func:`prepare_database`.
    """
    from app.core import models  # noqa: F401  (register tables on Base.metadata)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def prepare_database() -> None:
    """Bring the database to the current schema.

    Production (review package issue 4): run the Alembic migrations
    (0001-0005) instead of ``create_all`` so deployed schema changes are
    explicit and versioned, then assert no plaintext-legacy rows remain
    (review package issue 6). Development and tests keep ``create_all``.
    """
    from app.core import models  # noqa: F401  (register tables on Base.metadata)
    from app.core.config import settings

    if settings.is_production():
        await _run_alembic_upgrade()
        await assert_no_plaintext_rows()
    else:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)


def _load_alembic():
    """Import the real alembic distribution, dodging path shadowing.

    The migrations directory (``backend/alembic``, a package with an
    ``__init__.py``) shadows the installed ``alembic`` package whenever the
    process was started with the backend directory on ``sys.path`` (e.g.
    ``python -m uvicorn`` from ``backend/``). The app modules are already in
    ``sys.modules`` at that point, so the path entries can be dropped for
    the import and restored afterwards.
    """
    import sys
    from pathlib import Path

    backend_dir = str(Path(__file__).resolve().parents[2])
    shadowing = {backend_dir, "", "."}
    removed = [entry for entry in sys.path if entry in shadowing]
    for entry in removed:
        while entry in sys.path:
            sys.path.remove(entry)
    shadowed = [name for name in sys.modules if name == "alembic" or name.startswith("alembic.")]
    for name in shadowed:
        del sys.modules[name]
    try:
        from alembic import command  # noqa: F401
        from alembic.config import Config  # noqa: F401

        return command, Config
    finally:
        sys.path.extend(removed)


async def _run_alembic_upgrade() -> None:
    """Run ``alembic upgrade head`` against the configured DATABASE_URL."""
    import asyncio
    from pathlib import Path

    backend_dir = Path(__file__).resolve().parents[2]
    ini_path = backend_dir / "alembic.ini"
    if not ini_path.exists():
        raise RuntimeError(f"Alembic config not found at {ini_path}")

    command, Config = _load_alembic()

    def _upgrade() -> None:
        cfg = Config(str(ini_path))
        # script_location in alembic.ini is relative; anchor it to the file.
        cfg.set_main_option("script_location", str(backend_dir / "alembic"))
        command.upgrade(cfg, "head")

    await asyncio.to_thread(_upgrade)


#: Encrypted-value columns that must never hold legacy ``plain:`` values in
#: a production database.
_PLAINTEXT_CHECK_COLUMNS: tuple[tuple[str, str], ...] = (
    ("profiles", "name_enc"),
    ("profiles", "email_enc"),
    ("profiles", "preferences_enc"),
    ("profiles", "permissions_enc"),
    ("history_entries", "messages_enc"),
    ("users", "mfa_secret_enc"),
    ("users", "mfa_qr_enc"),
    ("users", "mfa_backup_codes_enc"),
)


async def assert_no_plaintext_rows() -> None:
    """Refuse production startup when legacy plaintext rows are present.

    Values written before FIELD_ENCRYPTION_KEY existed carry a ``plain:``
    prefix (review package issue 6). Serving them from production would
    silently keep health-adjacent data unencrypted.

    On PostgreSQL the RLS policies (migration 0007) hide rows whose subject
    does not match the ``app.subject_id`` GUC, so the check enumerates every
    user and counts per subject — otherwise it would silently match nothing.
    """
    from sqlalchemy import text

    async with engine.begin() as conn:
        per_subject: list[str] | None = None
        if conn.dialect.name == "postgresql":
            result = await conn.execute(text("SELECT id FROM users"))
            per_subject = [str(row[0]) for row in result.all()]

        for table, column in _PLAINTEXT_CHECK_COLUMNS:
            if per_subject is None:
                result = await conn.execute(
                    text(f"SELECT count(*) FROM {table} WHERE {column} LIKE 'plain:%'")
                )
                count = result.scalar_one()
            else:
                count = 0
                for subject_id in per_subject:
                    await conn.execute(
                        text("SELECT set_config('app.subject_id', :sid, true)"),
                        {"sid": subject_id},
                    )
                    result = await conn.execute(
                        text(f"SELECT count(*) FROM {table} WHERE {column} LIKE 'plain:%'")
                    )
                    count += result.scalar_one()
            if count:
                raise RuntimeError(
                    f"Production startup blocked: {count} row(s) in {table}.{column} "
                    "still store legacy plaintext (plain:) values. Re-encrypt or "
                    "migrate them before enabling production."
                )


async def dispose_db() -> None:
    """Dispose the engine connection pool (useful in tests/shutdown)."""
    await engine.dispose()
