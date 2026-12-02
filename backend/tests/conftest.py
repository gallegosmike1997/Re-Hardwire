"""Shared pytest fixtures for the Re-Hardwire backend test suite."""
from __future__ import annotations

import asyncio
import sys
from pathlib import Path

import numpy as np
import pytest

# ---------------------------------------------------------------------------
# Prevent sentence-transformers from downloading model weights during tests.
# The sandbox has no network, and the SBERT model is not needed for unit tests.
# A deterministic stand-in is injected into ``sys.modules`` so that
# ``from sentence_transformers import SentenceTransformer`` resolves to a mock
# whose ``encode()`` returns a fixed vector instead of reaching out to HuggingFace.
# ---------------------------------------------------------------------------
class _FakeSentenceTransformer:
    """Deterministic stand-in for ``sentence_transformers.SentenceTransformer``."""

    def __init__(self, model_name: str = "all-MiniLM-L6-v2", **kwargs):  # noqa: ARG002
        self.model_name = model_name

    def encode(self, text, **kwargs):  # noqa: ARG002
        # 384-dimensional vector matching all-MiniLM-L6-v2 output size
        return np.full(384, 0.5, dtype=np.float32)


class _FakeSentenceTransformersModule:
    SentenceTransformer = _FakeSentenceTransformer


sys.modules["sentence_transformers"] = _FakeSentenceTransformersModule()


# Make `app` importable when pytest is run from the backend/ folder.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """A FastAPI TestClient backed by an isolated data dir and database.

    Each test gets its own SQLite file (DATABASE_URL-equivalent) and a
    NullPool engine. NullPool matters because starlette's TestClient spins a
    fresh event loop per test; a pooled aiosqlite connection from a previous
    loop would raise "attached to a different loop" on reuse.
    """
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
    from sqlalchemy.pool import NullPool

    from app.core import config as config_module
    from app.core import database as database_module
    from app.rate_limit import RateLimitMiddleware

    monkeypatch.setattr(config_module.settings, "data_dir", tmp_path, raising=False)
    monkeypatch.setattr(
        config_module.settings, "analytics_file", tmp_path / "analytics.json", raising=False
    )
    monkeypatch.setattr(config_module.settings, "audio_dir", tmp_path / "audio", raising=False)
    config_module.settings.ensure_dirs()

    engine = create_async_engine(
        f"sqlite+aiosqlite:///{(tmp_path / 'test.db').as_posix()}",
        poolclass=NullPool,
    )
    monkeypatch.setattr(database_module, "engine", engine, raising=False)
    monkeypatch.setattr(
        database_module,
        "async_session",
        async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False),
        raising=False,
    )

    from fastapi.testclient import TestClient

    from app.main import app

    test_host = f"testclient-{tmp_path.name}"
    with TestClient(app, client=(test_host, 50000)) as test_client:
        # Force middleware stack construction, then clear the rate limiter:
        # it lives on the module-global app and would otherwise carry hits
        # from earlier tests (e.g. the 60-call rate-limit test) into later
        # ones inside its 60-second window.
        test_client.get("/health")
        current = app.middleware_stack
        while current is not None and not isinstance(current, RateLimitMiddleware):
            current = getattr(current, "app", None)
        if current is not None:
            current.reset()
        yield test_client

    asyncio.run(engine.dispose())


@pytest.fixture()
def auth_headers(client):
    """Authorization headers for a fresh anonymous device session."""
    response = client.post("/api/session")
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture()
def second_auth_headers(client):
    """Authorization headers for a second, independent anonymous device."""
    response = client.post("/api/session")
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}
