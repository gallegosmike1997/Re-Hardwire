# Re-Hardwire Backend — Security Review Package

Scope of this document: the backend under `backend/app` as of the auth/storage
hardening change (session-gated API, SQLAlchemy persistence, field-level
encryption). It gives a reviewer the full picture without reading every file.

---

## 1. Architecture

```
                         Browser (frontend/, React)
                          |  Bearer token (local storage)
                          |  every request via lib/api.ts -> lib/session.ts
                          v
+--------------------------------------------------------------+
| FastAPI app (backend/app/main.py)                            |
|                                                              |
|  ASGI middleware stack (outermost first):                    |
|    RequestBodyLimitMiddleware  - 1 MiB cap on /api/* bodies  |
|    RateLimitMiddleware         - 60 req/min per IP on       |
|                                  /api/llm,/api/route,/api/tts|
|    security-headers middleware - nosniff, DENY, no-referrer  |
|    CORSMiddleware              - explicit origin allowlist  |
|                                                              |
|  Routers (all user-data routes require a verified session):  |
|    /api/route      routing engine + enhanced routing         |
|    /api/llm        LLM pipeline (provider: local/ollama/     |
|                    openai), NDJSON streaming variant         |
|    /api/tts        placeholder WAV synthesis -> /audio files |
|    /api/history    per-user conversation history             |
|    /api/profile    per-user profile + permissions            |
|    /api/session    anonymous device session mint/refresh     |
|    /api/auth/*     OIDC register/login/logout, MFA endpoints |
|    /api/v1/capabilities  non-personal discovery (public)    |
|                                                              |
|  Session dependency: services/auth.require_session           |
|    verifies HMAC-signed token -> loads users row by          |
|    provider_sub -> SessionContext(user, subject, claims)     |
+--------------------------------------------------------------+
        |                                |
        v                                v
+---------------------+        +---------------------------+
| SQLAlchemy (async)  |        | Static files /audio       |
| app/core/database   |        | (audio_dir, secrets.token |
| DATABASE_URL        |        |  _hex names, no auth)     |
| - dev/test: SQLite  |        +---------------------------+
| - prod: PostgreSQL  |
+---------------------+        +---------------------------+
        |                      | LLM provider (HTTP)       |
        v                      | Ollama (loopback) or      |
+---------------------+        | OpenAI (external)         |
| Models (models.py)  |        +---------------------------+
| User                |
| Profile             |        +---------------------------+
| HistoryEntry        |        | OIDC identity provider    |
| RefreshToken        |        | (Auth0/Keycloak/custom),  |
| RevokedToken        |        | JWKS verification         |
| AuditEvent          |        +---------------------------+
| AbuseRecord         |
+---------------------+

Analytics stays a local JSON store (data/analytics.json) - counters only,
see section 3.
```

Key point: **every user-owned row carries `subject_id -> users.id`**. Endpoint
handlers never accept a user identifier from the client; ownership always
comes from the verified token's `sub` joined to `users.provider_sub`.

## 2. Session and auth model

- `POST /api/session` mints an anonymous subject (`usr_<uuid4 hex>`) and
  persists a `User` row, then issues an HMAC-SHA256 signed token
  (`payload.signature`, not full JWT) with `sub`, `iat`, `exp`, `jti`, plus a
  persisted, single-use **refresh token** (48-byte urlsafe value; only its
  SHA-256 hash is stored in `refresh_tokens`).
- `require_session` (services/auth.py) rejects: missing/malformed tokens,
  bad signatures, expired tokens, revoked `jti`s (checked against the
  **shared `revoked_tokens` database table**, so revocation survives
  restarts and holds across every instance), and — critically —
  **valid tokens whose `sub` has no live `users` row**. Identity is therefore
  database-backed, never merely "signature checks out".
- Refresh: `POST /api/session/refresh` accepts either credential and rotates:
  * a persisted refresh token — its row is revoked and a new refresh token
    issued, so every refresh token is single-use (replay is refused);
  * the access token within `AUTH_REFRESH_GRACE` (the flow the current
    frontend uses) — its `jti` is revoked in the shared table and a fresh
    refresh token is minted for the subject.
  Both paths return a new access token + new refresh token.
- Logout revokes the presented refresh token's row and puts the presented
  access token's `jti` in the shared denylist.
- `AUTH_SECRET` rotation: tokens signed with `AUTH_SECRET_PREVIOUS` verify
  during a rotation window; new tokens are always signed with the active
  secret. Dropping the previous variable retires old tokens immediately.
- OIDC: `services/oidc.py` defines the provider abstraction and the single
  provider singleton, initialized in the app lifespan from `OIDC_*` env vars.
  `POST /api/auth/register|login` verify ID tokens via JWKS (PyJWT) before
  creating or matching a `User` row. The app's own session tokens remain the
  HMAC scheme above; OIDC is the identity source, not the session issuer.
- MFA (`/api/auth/mfa/*`) operates **only on the session's own user row**;
  TOTP secrets, QR URIs and backup codes are stored encrypted
  (`mfa_*_enc` columns).

## 3. Data flow: where PII and health data go

| Data | Path | At rest | Leaves the machine? |
|---|---|---|---|
| Chat messages (user + assistant) | `POST /api/llm` -> LLM provider; persisted via `POST /api/history` -> `history_entries.messages_enc` | Sealed (AES-256-GCM field encryption when `FIELD_ENCRYPTION_KEY` is set; see note below) | Yes, to the configured LLM provider (Ollama stays on loopback; OpenAI does not) |
| Profile name/email/preferences/permissions | `profiles.name_enc/email_enc/preferences_enc/permissions_enc` | Sealed same as above | No |
| Routing decisions | `analytics` counters only | JSON store, denylisted keys | No |
| TTS audio | `audio_dir/<32-hex>.wav` served from `/audio` | Plaintext WAV (placeholder silence in the current engine), opaque filename, pruned to newest N files | No |
| Session identity | `users.provider_sub`, token in browser storage | Plaintext subject string; tokens never stored server-side | Token held in the client's local storage |
| MFA secrets | `users.mfa_*_enc` | Sealed same as above | No |
| Audit/abuse tables | `audit_events`, `abuse_records` | `details_enc` sealed; IPs in `abuse_records.client_ip` | No |

**Encryption note (fail-open in dev, fail-closed in prod).** The storage
layer uses `app/core/encryption.seal/unseal`: with `FIELD_ENCRYPTION_KEY`
set, values are encrypted (`enc:v1:` prefix); without it, values are stored
as `plain:` — explicit but readable. This keeps local development friction
low; production boot refuses without explicit opt-in, and a production
readiness check should assert the key is present (see open issues).

**Analytics PII denylist (services/analytics.py).** Every event payload is
filtered twice: a denylist (`FORBIDDEN_PAYLOAD_KEYS`: `messages`, `content`,
`text`, `userText`, `transcript`, `history`, `name`, `email`, `preferences`,
`answers`, `plan`, ...) has values replaced with nothing and the key flagged
in `redacted_keys`; an allowlist (`ALLOWED_PAYLOAD_KEYS`) drops any key that
has not been explicitly reviewed, so a future free-text field fails closed.
No transcripts, names, emails, or free text ever reach
`data/analytics.json`. Tests: `tests/test_analytics_privacy.py`.

What is logged: routing protocol names, confidence floats, emotional-state
labels, counters, session ids, durations. Nothing else passes the filter.

## 4. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes (default `sqlite+aiosqlite:///./data/dev.db`) | Async SQLAlchemy URL. PostgreSQL for any shared deployment: `postgresql+psycopg://user:pass@host:5432/db` (psycopg 3 drives both the async app engine and Alembic's sync migration engine) |
| `FIELD_ENCRYPTION_KEY` | Required for encryption and MFA; required in production | Base64 32-byte master key for field-level AES-256-GCM. Optional `FIELD_ENCRYPTION_KEY_PREVIOUS` for rotation |
| `AUTH_SECRET` | Required in production (>= 32 chars; weak/example values rejected — a random dev secret is substituted locally) | HMAC key for session tokens |
| `AUTH_SECRET_PREVIOUS` | No | Previous signing key during an `AUTH_SECRET` rotation; accepted for verification only |
| `AUTH_TOKEN_TTL` / `AUTH_SESSION_TTL` / `AUTH_REFRESH_GRACE` / `AUTH_REFRESH_TOKEN_TTL` | No | Session lifetimes (86400 / 2592000 / 604800 / 604800 s) |
| `OIDC_PROVIDER_NAME`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_AUTH_ENDPOINT`, `OIDC_TOKEN_ENDPOINT`, `OIDC_USERINFO_ENDPOINT`, `OIDC_JWKS_URI`, `OIDC_REVOCATION_ENDPOINT` | For OIDC login | Identity provider config; without them OIDC endpoints answer 503 but anonymous sessions still work |
| `CORS_ORIGINS` | No (defaults to localhost:3000) | Explicit origin allowlist; `*` is refused at startup |
| `APP_ENV` | No (default `development`) | `production` blocks startup unless `ALLOW_PRODUCTION_STARTUP=true` |
| `ALLOW_PRODUCTION_STARTUP` | No | Explicit operator opt-in past the production guard |
| `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_TIMEOUT`, `LLM_TEMPERATURE`, `LLM_MAX_TOKENS` | No | LLM pipeline; `local` = scripted, no network |
| `TTS_*`, `DEFAULT_PROTOCOL`, `HISTORY_LIMIT` | No | TTS and profile/history defaults |
| `RE_HARDWIRE_DATA_DIR` | No | Where analytics JSON + audio files live |
| `SQL_ECHO` | No | SQL logging (development only) |

## 5. Open issues (known, deliberate gaps)

Closed since the first review pass (kept here for the record):

- ~~In-process token revocation~~ — revoked `jti`s now live in the shared
  `revoked_tokens` database table (migration 0004), pruned opportunistically
  once the token's `exp` passes. Revocation survives restarts and is shared
  by every instance.
- ~~Refresh-token endpoints are implemented but unused~~ — `POST /api/session`
  now issues a persisted, single-use refresh token and
  `POST /api/session/refresh` rotates it (old row revoked, new row issued).
  Logout revokes both the refresh row and the access token's `jti`.
- ~~No `AUTH_SECRET` rotation story~~ — `AUTH_SECRET_PREVIOUS` is accepted
  for verification during a rotation; the production guard additionally
  requires a stable, explicit `AUTH_SECRET` (the per-process random fallback
  is refused in production).
- ~~Production did not require encryption at rest~~ — the production guard
  now refuses startup without both a stable `AUTH_SECRET` and
  `FIELD_ENCRYPTION_KEY` (on top of the existing
  `ALLOW_PRODUCTION_STARTUP` opt-in).
- ~~Missing HSTS/CSP~~ — `Strict-Transport-Security` and
  `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` are
  applied to every response.
- ~~Per-process rate limiting~~ — hits now live in the shared
  `rate_limit_hits` table (migration 0005), so the 60 req/min limit holds
  across every instance behind a load balancer. Limited requests upsert an
  `abuse_records` row. Client identity is the socket peer; set
  `TRUST_PROXY_HEADERS=true` (and only then) to honour `X-Forwarded-For`
  behind a trusted reverse proxy.
- ~~`/audio` static mount is unauthenticated~~ — TTS responses now return
  HMAC-signed, expiring URLs (`?exp=…&sig=…`, TTL `AUDIO_URL_TTL`, default
  3600 s); the static mount is wrapped by `SignedAudioStatic` and refuses
  missing, stale, or forged signatures with 403. Note: the signature proves
  the URL was minted by the server, not that the caller owns the audio —
  per-user audio ownership lands with real TTS.
- ~~No production migrations run at boot~~ — production boot (APP_ENV
  production) runs `alembic upgrade head` (0001–0005) via
  `database.prepare_database` instead of `create_all`, then asserts no
  legacy `plain:` rows exist in any encrypted column and refuses startup
  otherwise. Development and tests keep `create_all`.
- ~~MFA secret generation mutates `settings`~~ — removed; enrollment
  generates a fresh per-user secret (or uses the configured `MFA_SECRET`)
  and never writes back into the process-global settings object.
- ~~AuditEvent/AbuseRecord models exist but nothing writes them yet~~ —
  session create/refresh, register, login, login-denied, and logout now
  append PII-redacted, sealed rows to `audit_events`; 429s upsert
  `abuse_records`.
- ~~Production had no deployment path~~ — `backend/Dockerfile` (CPU-only
  torch), `docker-compose.yml` (backend + PostgreSQL 16), and
  `.env.production.example` document the full production bring-up.

Still open:

1. ~~Per-process rate limiting~~ — closed; see above. Residual: shared
   limiting is per client IP (or forwarded IP when `TRUST_PROXY_HEADERS` is
   set), not per authenticated subject.
2. ~~`/audio` static mount is unauthenticated~~ — closed with signed,
   expiring URLs; per-user ownership checks remain future work for real TTS.
3. ~~Email/password auth is not implemented~~ — closed. `POST /api/auth/register`
   with `provider=email_password` and `POST /api/auth/login` with
   `login_method=email_password` create and verify accounts against the shared
   `users` table (migration 0006: `password_hash`, lockout columns). Passwords
   are hashed with scrypt (parameters serialized in the hash; login rehashes
   transparently when the configured cost is raised). Repeated failures lock
   the account (`failed_login_count`/`locked_until`); every failure is audited
   with a reason code, and unknown-email and wrong-password return the same
   generic 401. Accounts with MFA enrolled must present a TOTP code at login.
   Tests: `tests/test_email_auth.py`.
4. ~~No production migrations run at boot~~ — closed; migrations now run in
   the production lifespan. Running them out-of-band (`alembic upgrade
   head` in the deploy pipeline) remains recommended for multi-replica
   rollouts.
5. ~~MFA secret generation mutates `settings`~~ — closed.
6. ~~Plaintext storage prefix in development~~ — closed for startup: the
   production guard refuses when `plain:` rows exist. A pre-production
   audit of an upgraded store should additionally re-encrypt them.
7. ~~AuditEvent/AbuseRecord models exist but nothing writes them yet~~ —
   closed. Auth/session events are audited, and business edits now are too:
   profile update/reset and history save/delete append PII-redacted,
   sealed rows with metadata only (field names, message counts — never
   profile values or message content). Tests: `tests/test_audit_business.py`.
   AbuseRecord rows are upserted by the rate limiter.
8. ~~Row-Level Security is not enforced in the database~~ — closed for the
   encrypted-data tables. Migration 0007 enables (and forces) RLS on
   `profiles` and `history_entries`: every command matches only rows whose
   `subject_id` equals the `app.subject_id` GUC, which the app pins to the
   verified identity per transaction (`app/core/storage/rls.py`, called from
   `require_session` and before every scoped statement). An unset GUC
   matches nothing, so an app-layer query that forgets its subject filter
   fails closed instead of leaking another subject's data. `audit_events`
   is insert-permissive (auth flows write rows before a session exists) and
   read-scoped, with no UPDATE/DELETE policy — append-only at the database
   level. Deliberately outside RLS: `users` (identity resolution precedes
   verification), `refresh_tokens` (rotation looks rows up by hash in a
   pre-auth flow), and the shared operational tables. The startup plaintext
   check enumerates each subject so it keeps seeing every row under RLS.
   Enforcement itself requires a PostgreSQL instance and is verified at
   deployment review; SQLite development keeps app-layer filtering only.
9. **Analytics remains a JSON file.** Deliberate (local-only, denylisted
    counters), but it is the one store outside the database; retention is a
    500-event cap.
10. **Health data classification is self-declared.** The app treats mood /
    stress text as health-adjacent; the LLM provider receives it in
    plaintext over HTTPS. A deployment handling real patients must use a
    loopback-only provider or a BAAs-covered service.
11. **Two token schemes coexist by design.** OIDC ID tokens (PyJWT/JWKS)
    establish identity at register/login; app session tokens are the HMAC
    scheme described in section 2. A reviewer may prefer minting OIDC-backed
    JWTs instead; the current split is intentional but should be confirmed
    as acceptable for the target deployment.

## 6. Test coverage of the security boundary

- `tests/test_authz.py` — 401 on every protected route for anonymous
  callers; valid-signature/unknown-subject rejection; logout revocation;
  row-level ownership checks against the database; cross-user read/delete
  isolation for history and profiles.
- `tests/test_api.py` — per-endpoint contract tests including
  unauthenticated 401s and per-device isolation for history/profile.
- `tests/test_analytics_privacy.py` — denylist/allowlist enforcement.
- `tests/test_rate_limit.py` — 429 behavior.
- `tests/test_token_security.py` — refresh-token rotation and replay
  refusal, logout revocation of the refresh row, shared (DB-backed) jti
  revocation surviving a simulated restart, `AUTH_SECRET` rotation via
  `AUTH_SECRET_PREVIOUS`, HSTS/CSP headers.
- Run: `cd backend && python -m pytest`
