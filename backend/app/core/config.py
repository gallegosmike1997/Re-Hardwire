"""
Re-Hardwire backend configuration.

Every value is read from the environment (optionally via a ``.env`` file next
to the ``backend/`` folder) and exposed through the single ``settings``
instance so all modules read configuration the same way.
"""
from __future__ import annotations

import os
import secrets
from pathlib import Path

try:  # python-dotenv is in requirements.txt, but stay import-safe.
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - fallback when dotenv is absent
    def load_dotenv(*_args: object, **_kwargs: object) -> bool:
        return False


BASE_DIR = Path(__file__).resolve().parents[2]  # .../backend

load_dotenv(BASE_DIR / ".env")


def _env_list(name: str, default: str) -> list[str]:
    """Parse a comma separated environment variable into a list."""
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


_AUTH_SECRET_WEAK = {"replace-with-a-long-random-secret", "changeme"}


def _valid_secret(value: str) -> bool:
    """A signing secret must be long and not a known example value."""
    return len(value) >= 32 and value.lower() not in _AUTH_SECRET_WEAK


class Settings:
    """Runtime settings for the Re-Hardwire backend."""

    app_env = os.getenv("APP_ENV", "development").strip().lower()
    #: Explicit reviewer/operator opt-in required to boot with APP_ENV=production
    #: while the backend is still under security review (see docs/REVIEW_PACKAGE.md).
    allow_production_startup = (
        os.getenv("ALLOW_PRODUCTION_STARTUP", "").strip().lower() == "true"
    )
    app_name = "Re-Hardwire Backend"
    description = "Routing Engine • LLM Pipeline • TTS • Success Tracker"
    version = "1.0.0"
    engine = "Re-Hardwire Core v1"

    api_prefix = "/api"
    cors_origins = _env_list(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    )

    data_dir = Path(os.getenv("RE_HARDWIRE_DATA_DIR", str(BASE_DIR / "data")))
    analytics_file = data_dir / "analytics.json"
    audio_dir = data_dir / "audio"

    #: User profiles, history and identities live in the database named by
    #: DATABASE_URL (see app.core.database); no per-user JSON files remain.

    default_protocol = os.getenv("DEFAULT_PROTOCOL", "Resilience Builder Level 3")
    history_limit = int(os.getenv("HISTORY_LIMIT", "100"))

    llm_provider = os.getenv("LLM_PROVIDER", "local")
    llm_model = os.getenv("LLM_MODEL", "re-hardwire-local")
    llm_api_key = os.getenv("LLM_API_KEY", os.getenv("OPENAI_API_KEY", ""))
    llm_base_url = os.getenv("LLM_BASE_URL", "")
    llm_timeout = float(os.getenv("LLM_TIMEOUT", "20"))
    llm_temperature = float(os.getenv("LLM_TEMPERATURE", "0.7"))
    llm_max_tokens = int(os.getenv("LLM_MAX_TOKENS", "1024"))
    #: Provider allowlist exposed to clients; clients may only select from it.
    llm_provider_options = _env_list(
        "LLM_PROVIDER_OPTIONS",
        "local,openai,ollama,gemma",
    )

    tts_voice = os.getenv("TTS_VOICE", "re-hardwire-core")
    tts_speed = float(os.getenv("TTS_SPEED", "1.0"))
    tts_words_per_minute = int(os.getenv("TTS_WORDS_PER_MINUTE", "150"))

    # Never fall back to an example or weak signing key. A random development
    # secret is safe for local use; a real auth deployment must set a stable
    # secret through its secret manager.
    _auth_secret = os.getenv("AUTH_SECRET", "").strip()

    #: True when a real AUTH_SECRET came from the environment. Local runs
    #: fall back to a per-process random secret; production requires an
    #: explicit stable secret (see main.py's production guard).
    auth_secret_configured = _valid_secret(_auth_secret)
    auth_secret = (
        _auth_secret
        if auth_secret_configured
        else secrets.token_urlsafe(32)
    )
    #: Previous signing key, still accepted for verification only while
    #: operators rotate AUTH_SECRET (tokens issued under it stay valid until
    #: they expire; new tokens are always signed with the active secret).
    _auth_secret_previous = os.getenv("AUTH_SECRET_PREVIOUS", "").strip()
    auth_secret_previous = _auth_secret_previous if _valid_secret(_auth_secret_previous) else ""
    auth_token_ttl = int(os.getenv("AUTH_TOKEN_TTL", "86400"))
    #: Anonymous device sessions live for this long before needing a refresh.
    auth_session_ttl = int(os.getenv("AUTH_SESSION_TTL", str(30 * 86400)))
    #: An expired session token may still be refreshed within this grace window.
    auth_refresh_grace = int(os.getenv("AUTH_REFRESH_GRACE", str(7 * 86400)))
    #: Lifetime of the persisted, rotating refresh token.
    auth_refresh_token_ttl = int(os.getenv("AUTH_REFRESH_TOKEN_TTL", str(7 * 86400)))

    # --- OIDC Provider Configuration (task 1.2) ---
    oidc_provider_name = os.getenv("OIDC_PROVIDER_NAME", "oidc")
    oidc_provider_issuer = os.getenv("OIDC_ISSUER", "").strip()
    oidc_client_id = os.getenv("OIDC_CLIENT_ID", "").strip()
    oidc_client_secret = os.getenv("OIDC_CLIENT_SECRET", "").strip()
    oidc_auth_endpoint = os.getenv("OIDC_AUTH_ENDPOINT", "").strip()
    oidc_token_endpoint = os.getenv("OIDC_TOKEN_ENDPOINT", "").strip()
    oidc_userinfo_endpoint = os.getenv("OIDC_USERINFO_ENDPOINT", "").strip()
    oidc_jwks_uri = os.getenv("OIDC_JWKS_URI", "").strip()
    oidc_revocation_endpoint = os.getenv("OIDC_REVOCATION_ENDPOINT", "").strip()

    default_permissions = _env_list(
        "DEFAULT_PERMISSIONS",
        "chat,history,tts,analytics,voice_input",
    )

    # --- MFA Configuration (task 1.5) ---
    mfa_issuer = os.getenv("MFA_ISSUER", "Re-Hardwire").strip()
    mfa_secret = os.getenv("MFA_SECRET", "").strip()  # Base32 secret (auto-generated if empty)
    mfa_totp_drift = int(os.getenv("MFA_TOTP_DRIFT", "4"))
    mfa_allow_backup_codes = os.getenv("MFA_ALLOW_BACKUP_CODES", "true").strip().lower() == "true"

    # --- Email/password authentication (review package issue 3) ---
    #: scrypt cost parameters for password hashing. Defaults target ~32 MiB
    #: per hash; lower them only for local test runs.
    password_scrypt_n = int(os.getenv("PASSWORD_SCRYPT_N", "32768"))
    password_scrypt_r = int(os.getenv("PASSWORD_SCRYPT_R", "8"))
    password_scrypt_p = int(os.getenv("PASSWORD_SCRYPT_P", "1"))
    #: Consecutive failed logins before the account locks...
    password_lockout_threshold = int(os.getenv("PASSWORD_LOCKOUT_THRESHOLD", "5"))
    #: ...for this many seconds.
    password_lockout_seconds = int(os.getenv("PASSWORD_LOCKOUT_SECONDS", "900"))

    # --- Production hardening (review package issues 1-3) ---
    #: Trust X-Forwarded-For / X-Real-IP when the app sits behind a reverse
    #: proxy or load balancer. Leave false when clients can reach the app
    #: directly, otherwise callers could spoof their rate-limit identity.
    trust_proxy_headers = os.getenv("TRUST_PROXY_HEADERS", "").strip().lower() == "true"
    #: Lifetime of signed /audio URLs in seconds; expired links return 403.
    audio_url_ttl = int(os.getenv("AUDIO_URL_TTL", "3600"))

    def is_production(self) -> bool:
        return self.app_env in {"prod", "production"}

    def ensure_dirs(self) -> None:
        """Create the data directories if they do not exist yet."""
        self.data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.audio_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        if os.name != "nt":
            os.chmod(self.data_dir, 0o700)
            os.chmod(self.audio_dir, 0o700)
            if self.analytics_file.exists():
                os.chmod(self.analytics_file, 0o600)


settings = Settings()
settings.ensure_dirs()
