/**
 * Device session management for the backend API.
 *
 * The backend scopes every private route (chat, history, profile) to the device
 * that owns the verified session token. This module lazily creates an anonymous
 * session, caches the token on-device, refreshes it when the backend rejects it
 * as expired (401), and retries the original request once.
 *
 * Offline-first contract: when no API base URL is configured (production and
 * Capacitor builds) every function is a safe no-op that returns `null`, so the
 * app never blocks on a network call it is not meant to make.
 */
import { config } from './config';
import {
  getActiveProfileId,
  getGlobalStorage,
  removeGlobalStorage,
  setGlobalStorage,
} from './storage';

export interface SessionResponse {
  token: string;
  subject: string;
  expiresIn?: number;
  /** One-time rotating refresh token (hashed server-side), when issued. */
  refreshToken?: string;
  refreshTokenExpiresIn?: number;
  /** Auth error detail from the backend, when the request failed. */
  detail?: string;
}

const TOKEN_KEY = 're-hardwire-session-token';
const REFRESH_TOKEN_KEY = 're-hardwire-session-refresh';
const SUBJECT_KEY = 're-hardwire-session-subject';
/** Anonymous device subjects are ``usr_...``; email accounts are ``eml_...``. */
const ACCOUNT_SUBJECT_PREFIX = 'eml_';
/** In-flight session creation, so concurrent callers share one request. */
let inflight: { profileId: string; promise: Promise<string | null> } | null = null;

function tokenKey(profileId: string): string {
  return profileId === 'default' ? TOKEN_KEY : `${TOKEN_KEY}:${profileId}`;
}

function refreshKey(profileId: string): string {
  return profileId === 'default' ? REFRESH_TOKEN_KEY : `${REFRESH_TOKEN_KEY}:${profileId}`;
}

function subjectKey(profileId: string): string {
  return profileId === 'default' ? SUBJECT_KEY : `${SUBJECT_KEY}:${profileId}`;
}

function readStoredToken(profileId = getActiveProfileId()): string | null {
  return getGlobalStorage<string>(tokenKey(profileId));
}

function storeToken(token: string | null, profileId = getActiveProfileId()): void {
  if (token) setGlobalStorage(tokenKey(profileId), token);
  else removeGlobalStorage(tokenKey(profileId));
}

function readStoredRefresh(profileId = getActiveProfileId()): string | null {
  return getGlobalStorage<string>(refreshKey(profileId));
}

function storeRefresh(token: string | null, profileId = getActiveProfileId()): void {
  if (token) setGlobalStorage(refreshKey(profileId), token);
  else removeGlobalStorage(refreshKey(profileId));
}

function readStoredSubject(profileId = getActiveProfileId()): string | null {
  return getGlobalStorage<string>(subjectKey(profileId));
}

function storeSubject(subject: string | null, profileId = getActiveProfileId()): void {
  if (subject) setGlobalStorage(subjectKey(profileId), subject);
  else removeGlobalStorage(subjectKey(profileId));
}

/** The currently cached token, or null when a session must be created. */
export function currentToken(): string | null {
  return readStoredToken();
}

async function postJson(url: string, body: unknown): Promise<SessionResponse | null> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) return null;
  const parsed = (await response.json().catch(() => null)) as SessionResponse | null;
  return typeof parsed?.token === 'string' && parsed.token ? parsed : null;
}

/**
 * Return a valid session token, creating a fresh anonymous session if needed.
 *
 * Returns `null` when the API is not configured (offline-first builds) or the
 * backend cannot be reached; callers should treat that as "no backend" and fall
 * back to on-device behaviour.
 */
export async function ensureSession(): Promise<string | null> {
  if (!config.api.baseUrl) return null;

  const profileId = getActiveProfileId();
  const cached = readStoredToken(profileId);
  if (cached) return cached;

  if (!inflight || inflight.profileId !== profileId) {
    const promise = (async () => {
      try {
        const created = await postJson(`${config.api.baseUrl}/api/session`, {});
        if (!created) return null;
        storeToken(created.token, profileId);
        if (created.refreshToken) storeRefresh(created.refreshToken, profileId);
        storeSubject(created.subject, profileId);
        return getActiveProfileId() === profileId ? created.token : null;
      } catch {
        return null;
      } finally {
        if (inflight?.profileId === profileId) inflight = null;
      }
    })();
    inflight = { profileId, promise };
  }
  return inflight.promise;
}

/**
 * Re-establish a session after the backend rejected the old token.
 *
 * The refresh endpoint is tried first so the device keeps the same identity -
 * and therefore its own profile and history. Only a refresh that the backend
 * refuses falls back to a brand new anonymous subject. Concurrent callers
 * share one in-flight refresh so a second refresh cannot revoke the token the
 * first refresh just stored.
 */
let refreshInflight: Promise<string | null> | null = null;

export async function refreshSession(): Promise<string | null> {
  if (!config.api.baseUrl) return null;
  const profileId = getActiveProfileId();

  if (!refreshInflight) {
    refreshInflight = (async () => {
      const previous = readStoredToken(profileId);

      // Preferred: rotate the persisted refresh token. The backend revokes
      // the presented one and issues a replacement, so only store the result
      // when this call still owns the stored refresh token.
      const storedRefresh = readStoredRefresh(profileId);
      if (storedRefresh) {
        try {
          const rotated = await postJson(`${config.api.baseUrl}/api/session/refresh`, {
            token: storedRefresh,
          });
          if (rotated && readStoredRefresh(profileId) === storedRefresh) {
            storeToken(rotated.token, profileId);
            if (rotated.refreshToken) storeRefresh(rotated.refreshToken, profileId);
            storeSubject(rotated.subject, profileId);
            return getActiveProfileId() === profileId ? rotated.token : null;
          }
        } catch {
          /* fall through to the access-token grace flow */
        }
      }

      if (previous) {
        // The refresh endpoint revokes the presented token when it issues the
        // replacement, so only store the new token when the refresh started
        // from the token that is still current; otherwise a parallel refresh
        // already moved this device on to its own replacement.
        try {
          const renewed = await postJson(`${config.api.baseUrl}/api/session/refresh`, { token: previous });
          if (renewed && readStoredToken(profileId) === previous) {
            storeToken(renewed.token, profileId);
            return getActiveProfileId() === profileId ? renewed.token : null;
          }
          if (renewed) return getActiveProfileId() === profileId ? renewed.token : null;
        } catch {
          /* fall through to a fresh session */
        }
      }

      // Refresh refused (or the stored token already moved on): only mint a
      // fresh anonymous subject when this call still owns the stored token.
      if (readStoredToken(profileId) === previous) {
        storeToken(null, profileId);
        if (getActiveProfileId() !== profileId) return null;
        return ensureSession();
      }
      return getActiveProfileId() === profileId ? readStoredToken(profileId) : null;
    })().finally(() => {
      refreshInflight = null;
    });
  }

  return refreshInflight;
}

/** Authorization headers for a request, or `{}` when no session is available. */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await ensureSession();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Forget the cached token (e.g. on sign-out / profile reset). */
export function clearSession(): void {
  storeToken(null);
  storeRefresh(null);
  storeSubject(null);
}

// --- Email/password accounts (backend /api/auth) ---

export interface AuthResult {
  ok: boolean;
  subject?: string;
  error?: string;
  /** True when the account is MFA-enrolled and a TOTP code must be entered. */
  requiresMfa?: boolean;
  /** True when the account is locked after repeated failed logins. */
  locked?: boolean;
  /** True when registration hit an existing account with this email. */
  alreadyExists?: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OFFLINE_ERROR = 'Sign-in needs the optional backend, which is not configured. The app works fully offline without an account.';
const NETWORK_ERROR = 'Could not reach the backend. Check your connection and try again.';

async function postAuth(
  url: string,
  body: unknown,
): Promise<{ status: number; data: SessionResponse | null }> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    });
    const data = (await response.json().catch(() => null)) as SessionResponse | null;
    return { status: response.status, data: typeof data?.token === 'string' || data?.detail ? data : null };
  } catch {
    return { status: 0, data: null };
  }
}

function validateCredentials(email: string, password: string): string | null {
  if (!EMAIL_RE.test(email.trim())) return 'Enter a valid email address.';
  if (password.length < 8) return 'Passwords must be at least 8 characters.';
  return null;
}

/**
 * Sign in with an email/password account, storing the issued session.
 *
 * Returns `{ ok: false, requiresMfa: true }` when the account is enrolled in
 * MFA and the call must be repeated with the 6-digit authenticator code.
 */
export async function signInWithPassword(email: string, password: string, totp?: string): Promise<AuthResult> {
  if (!config.api.baseUrl) return { ok: false, error: OFFLINE_ERROR };
  const validation = validateCredentials(email, password);
  if (validation) return { ok: false, error: validation };

  const normalized = email.trim().toLowerCase();
  const { status, data } = await postAuth(`${config.api.baseUrl}/api/auth/login`, {
    email: normalized,
    password,
    login_method: 'email_password',
    ...(totp ? { totp } : {}),
  });

  if (status === 200 && data?.token) {
    const profileId = getActiveProfileId();
    storeToken(data.token, profileId);
    if (data.refreshToken) storeRefresh(data.refreshToken, profileId);
    if (data.subject) storeSubject(data.subject, profileId);
    return { ok: true, subject: data.subject };
  }
  if (status === 423) {
    return { ok: false, locked: true, error: 'This account is temporarily locked after repeated failed sign-ins. Try again later.' };
  }
  if (status === 401 && data?.detail?.includes('MFA')) {
    return { ok: false, requiresMfa: true, error: 'Enter the 6-digit code from your authenticator app.' };
  }
  if (status === 401) {
    return { ok: false, error: 'Invalid email or password.' };
  }
  return { ok: false, error: status === 0 ? NETWORK_ERROR : 'Sign-in failed. Please try again.' };
}

/**
 * Register a new email/password account and store its first session.
 */
export async function registerWithPassword(email: string, password: string): Promise<AuthResult> {
  if (!config.api.baseUrl) return { ok: false, error: OFFLINE_ERROR };
  const validation = validateCredentials(email, password);
  if (validation) return { ok: false, error: validation };

  const normalized = email.trim().toLowerCase();
  const { status, data } = await postAuth(`${config.api.baseUrl}/api/auth/register`, {
    email: normalized,
    password,
    provider: 'email_password',
  });

  if (status === 200 && data?.token) {
    const profileId = getActiveProfileId();
    storeToken(data.token, profileId);
    if (data.refreshToken) storeRefresh(data.refreshToken, profileId);
    if (data.subject) storeSubject(data.subject, profileId);
    return { ok: true, subject: data.subject };
  }
  if (status === 409) {
    return { ok: false, alreadyExists: true, error: 'An account with this email already exists. Sign in instead.' };
  }
  return { ok: false, error: status === 0 ? NETWORK_ERROR : 'Registration failed. Please try again.' };
}

/**
 * Sign out of the account session and revoke it on the backend (best effort).
 *
 * The next backend call lazily mints a fresh anonymous device session, so the
 * app keeps working locally without an account.
 */
export async function signOut(): Promise<void> {
  const profileId = getActiveProfileId();
  const token = readStoredToken(profileId);
  if (config.api.baseUrl && token) {
    try {
      await fetch(`${config.api.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      /* best-effort; the local sign-out must not depend on the network */
    }
  }
  clearSession();
}

/**
 * The stored subject for the active profile, or null before the first
 * backend session. Subjects starting with ``eml_`` belong to signed-in
 * email/password accounts.
 */
export function sessionSubject(): string | null {
  return readStoredSubject();
}

/** True when the stored session belongs to an email/password account. */
export function isSignedIn(): boolean {
  return readStoredSubject()?.startsWith(ACCOUNT_SUBJECT_PREFIX) ?? false;
}
