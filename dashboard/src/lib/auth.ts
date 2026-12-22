import type {
  AuthSession,
  AuthUser,
  LoginFormValues,
  LoginResponse,
  MeResponse,
} from "../types/auth";
import { ApiError, request } from "./api";
import { ENDPOINTS } from "./endpoints";

/**
 * Session store backed by the real auth API.
 *
 * `signIn` posts to /auth/login and stores the returned JWT; `signOut` tells
 * the server and clears local state; `getSession` reads the cached snapshot.
 *
 * When `remember` is true ("Remember me on this device"), the session persists in
 * `localStorage` across browser restarts and the user's email is remembered on
 * this device. When `remember` is false, the session lives only in
 * `sessionStorage` for the current tab/session and clears on close.
 */

const SESSION_KEY = "salesflow.session";
const REMEMBERED_EMAIL_KEY = "salesflow.rememberedEmail";

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

function hasSessionStorage(): boolean {
  return typeof window !== "undefined" && !!window.sessionStorage;
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthSession;
    // Guard against a hand-edited, half-written, or pre-integration value.
    // A session without a token cannot authenticate anything, so it is dropped.
    if (!parsed?.token || !parsed?.user?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readStored(): AuthSession | null {
  if (hasSessionStorage()) {
    const tabSession = parseSession(window.sessionStorage.getItem(SESSION_KEY));
    if (tabSession) return tabSession;
  }
  if (hasLocalStorage()) {
    return parseSession(window.localStorage.getItem(SESSION_KEY));
  }
  return null;
}

/** Read the email remembered on this device, if the user opted in. */
export function getRememberedEmail(): string {
  if (!hasLocalStorage()) return "";
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeRememberedEmail(email: string | null) {
  if (!hasLocalStorage()) return;
  try {
    if (email) {
      window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/** Cached snapshot of the session (undefined = not read yet). */
let cached: AuthSession | null | undefined;

/** Read the stored session, or null when signed out. */
export function getSession(): AuthSession | null {
  if (cached === undefined) cached = readStored();
  return cached;
}

type SessionListener = () => void;
const listeners = new Set<SessionListener>();

/** Subscribe to session changes. Returns an unsubscribe function. */
export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit() {
  for (const listener of listeners) listener();
}

// Keep in-memory session cache aligned when another tab logs in, switches users, or signs out.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY && event.key !== null) return;
    cached = readStored();
    emit();
  });
}

/** Persist (or clear) a session and notify subscribers. */
function writeSession(session: AuthSession | null) {
  cached = session;
  if (session) {
    const serialized = JSON.stringify(session);
    if (session.remember) {
      if (hasLocalStorage()) {
        window.localStorage.setItem(SESSION_KEY, serialized);
      }
      if (hasSessionStorage()) {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } else {
      if (hasSessionStorage()) {
        window.sessionStorage.setItem(SESSION_KEY, serialized);
      }
      if (hasLocalStorage()) {
        window.localStorage.removeItem(SESSION_KEY);
      }
    }
  } else {
    if (hasSessionStorage()) {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
    if (hasLocalStorage()) {
      window.localStorage.removeItem(SESSION_KEY);
    }
  }
  emit();
}

/**
 * Patch the signed-in user's own fields (e.g. after a profile edit) without
 * touching the auth token. Keeps the topbar in sync immediately.
 */
export function updateSessionUser(patch: Partial<AuthUser>) {
  const session = getSession();
  if (!session) return;
  writeSession({ ...session, user: { ...session.user, ...patch } });
}

/**
 * Clear the session.
 *
 * The token is cleared locally first: the user must be signed out even if the
 * network call fails, and the server's logout is stateless (it returns a
 * message without invalidating the JWT).
 */
export function signOut() {
  const token = getSession()?.token;
  writeSession(null);

  if (token) {
    // Fire and forget — a failure here must not block the local sign-out.
    void request<unknown>(ENDPOINTS.auth.logout, { method: "POST", token }).catch(
      () => undefined,
    );
  }
}

/**
 * The outcome of a sign-in attempt.
 */
export type SignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: string };

/**
 * Turn an API failure into a message worth showing a user.
 */
function describeAuthFailure(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      // the error confirms that backend is unreachable either backend is down or the user is offline
      return "Cannot reach the server. Check that the backend is running.";
    }
    if (error.status === 403) {
      return error.message || "Employee account disabled.";
    }
    if (error.status === 401 || error.status >= 500) {
      return "Incorrect email or password. Please try again.";
    }
    // 400 and anything else: the server's own wording is more specific.
    if (error.message && error.message !== "Internal server error") {
      return error.message;
    }
    return "Sign in failed. Please try again.";
  }
  return "Something went wrong. Please try again.";
}

/**
 * Attempt to sign in against POST /api/v1/auth/login.
 *
 * Sends the email exactly as the backend expects and stores the issued token.
 */
export async function signIn(values: LoginFormValues): Promise<SignInResult> {
  const email = (values.email || "").trim().toLowerCase();
  const password = values.password;

  if (!email || !password) {
    return { ok: false, error: "Please enter your email and password." };
  }

  try {
    const data = await request<LoginResponse>(ENDPOINTS.auth.login, {
      method: "POST",
      body: { email, password },
    });

    if (!data?.token || !data?.user) {
      return { ok: false, error: "Sign in failed. Please try again." };
    }

    const session: AuthSession = {
      token: data.token,
      user: data.user,
      signedInAt: new Date().toISOString(),
      remember: values.remember,
    };
    writeRememberedEmail(values.remember ? data.user.email : null);
    writeSession(session);
    return { ok: true, session };
  } catch (error) {
    return { ok: false, error: describeAuthFailure(error) };
  }
}

/**
 * Re-read the signed-in user from GET /api/v1/auth/me.
 *
 * Used on load so a stale cached `user` (renamed in another tab, role changed,
 * account deactivated) corrects itself. A 401 means the token is no longer
 * valid, so the session is cleared and the caller is sent back to /login.
 */
export async function refreshSession(): Promise<AuthSession | null> {
  const session = getSession();
  if (!session) return null;

  try {
    const data = await request<MeResponse>(ENDPOINTS.auth.me, {
      token: session.token,
    });
    if (!data?.user) return session;
    const next: AuthSession = { ...session, user: data.user };
    writeSession(next);
    return next;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      writeSession(null);
      return null;
    }
    // Network hiccup: keep the cached session rather than signing the user out.
    return session;
  }
}
