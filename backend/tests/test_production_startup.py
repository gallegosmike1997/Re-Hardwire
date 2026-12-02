"""Tests for the production-startup guard in main.py.

``APP_ENV=production`` must refuse to boot until the security review has been
accepted (``ALLOW_PRODUCTION_STARTUP=true``) and the required secrets are
configured:

* ``AUTH_SECRET`` — a stable signing secret of at least 32 characters;
* ``FIELD_ENCRYPTION_KEY`` — a base64-encoded 32-byte master key, without
  which profile, history and MFA fields would be stored as plaintext.

These tests verify that behaviour by importing the app in a subprocess so the
guard runs at import time.
"""
import base64
import os
import subprocess
import sys

import pytest

VALID_AUTH_SECRET = "a" * 40
VALID_FIELD_KEY = base64.b64encode(b"0" * 32).decode("ascii")


def _run_import(env_vars: dict) -> subprocess.CompletedProcess:
    """Import ``app.main`` with the given environment; the guard fires on import."""
    env = os.environ.copy()
    # Never inherit a review opt-in or secrets from the developer's shell.
    for name in (
        "ALLOW_PRODUCTION_STARTUP",
        "AUTH_SECRET",
        "AUTH_SECRET_PREVIOUS",
        "FIELD_ENCRYPTION_KEY",
    ):
        env.pop(name, None)
    env.update(env_vars)
    return subprocess.run(
        [sys.executable, "-c", "import app.main"],
        cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )


@pytest.mark.production
def test_production_without_review_opt_in_fails():
    """Production mode must abort while the security review is outstanding."""
    proc = _run_import({"APP_ENV": "production"})
    assert proc.returncode != 0, proc.stderr
    assert "security review" in proc.stderr, proc.stderr


@pytest.mark.production
def test_production_without_auth_secret_fails():
    """An accepted review still requires a stable AUTH_SECRET."""
    proc = _run_import(
        {
            "APP_ENV": "production",
            "ALLOW_PRODUCTION_STARTUP": "true",
        }
    )
    assert proc.returncode != 0, proc.stderr
    assert "AUTH_SECRET" in proc.stderr, proc.stderr


@pytest.mark.production
def test_production_with_weak_auth_secret_fails():
    """Example or short secrets must be rejected even when explicitly set."""
    proc = _run_import(
        {
            "APP_ENV": "production",
            "ALLOW_PRODUCTION_STARTUP": "true",
            "AUTH_SECRET": "changeme",
        }
    )
    assert proc.returncode != 0, proc.stderr
    assert "AUTH_SECRET" in proc.stderr, proc.stderr


@pytest.mark.production
def test_production_without_field_encryption_key_fails():
    """An accepted review with a signing secret still needs the master key."""
    proc = _run_import(
        {
            "APP_ENV": "production",
            "ALLOW_PRODUCTION_STARTUP": "true",
            "AUTH_SECRET": VALID_AUTH_SECRET,
        }
    )
    assert proc.returncode != 0, proc.stderr
    assert "FIELD_ENCRYPTION_KEY" in proc.stderr, proc.stderr


@pytest.mark.production
def test_production_with_required_secrets_boots():
    """With the review accepted and both secrets set, the app must import."""
    proc = _run_import(
        {
            "APP_ENV": "production",
            "ALLOW_PRODUCTION_STARTUP": "true",
            "AUTH_SECRET": VALID_AUTH_SECRET,
            "FIELD_ENCRYPTION_KEY": VALID_FIELD_KEY,
        }
    )
    assert proc.returncode == 0, proc.stderr
