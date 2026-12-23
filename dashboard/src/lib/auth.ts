import type {
  AuthSession,
  AuthUser,
  LoginFormValues,
  LoginResponse,
  LoginSecurityConfig,
  MeResponse,
  MfaChallengeInfo,
} from "../types/auth";
import { ApiError, request } from "./api";
import { ENDPOINTS } from "./endpoints";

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

let cached: AuthSession | null | undefined;

export function getSession(): AuthSession | null {
  if (cached === undefined) cached = readStored();
  return cached;
}

type SessionListener = () => void;
const listeners = new Set<SessionListener>();

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit() {
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY && event.key !== null) return;
    cached = readStored();
    emit();
  });
}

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

export function updateSessionUser(patch: Partial<AuthUser>) {
  const session = getSession();
  if (!session) return;
  writeSession({ ...session, user: { ...session.user, ...patch } });
}

export function signOut() {
  const token = getSession()?.token;
  writeSession(null);

  if (token) {
    void request<unknown>(ENDPOINTS.auth.logout, { method: "POST", token }).catch(
      () => undefined,
    );
  }
}

export type SignInResult =
  | { ok: true; mfaRequired?: false; session: AuthSession }
  | { ok: true; mfaRequired: true; mfa: MfaChallengeInfo }
  | { ok: false; error: string };

function describeAuthFailure(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "Cannot reach the server. Check that the backend is running.";
    }
    if (error.status === 403) {
      return error.message || "Employee account disabled.";
    }
    if (error.status === 401) {
      if (
        error.message &&
        error.message !== "Invalid email or password" &&
        error.message !== "Internal server error"
      ) {
        return error.message;
      }
      return "Incorrect email or password. Please try again.";
    }
    if (error.status >= 500) {
      return error.message && error.message !== "Internal server error"
        ? error.message
        : "Unable to complete sign in right now. Please try again.";
    }
    if (error.message && error.message !== "Internal server error") {
      return error.message;
    }
    return "Sign in failed. Please try again.";
  }
  return "Something went wrong. Please try again.";
}

export async function fetchLoginSecurityConfig(): Promise<LoginSecurityConfig> {
  return request<LoginSecurityConfig>(ENDPOINTS.auth.loginConfig);
}

export async function signIn(values: LoginFormValues): Promise<SignInResult> {
  const email = (values.email || "").trim().toLowerCase();
  const password = values.password;

  if (!email || !password) {
    return { ok: false, error: "Please enter your email and password." };
  }

  try {
    const data = await request<LoginResponse>(ENDPOINTS.auth.login, {
      method: "POST",
      body: {
        email,
        password,
        ...(values.turnstileToken
          ? { turnstileToken: values.turnstileToken }
          : {}),
      },
    });

    if ("mfaRequired" in data && data.mfaRequired) {
      return {
        ok: true,
        mfaRequired: true,
        mfa: {
          mfaToken: data.mfaToken,
          maskedEmail: data.maskedEmail,
          expiresInMinutes: data.expiresInMinutes,
        },
      };
    }

    if (!("token" in data) || !data.token || !data.user) {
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

export async function verifyMfaCode(params: {
  mfaToken: string;
  code: string;
  remember: boolean;
}): Promise<SignInResult> {
  try {
    const data = await request<{ token: string; user: AuthUser }>(
      ENDPOINTS.auth.mfaVerify,
      {
        method: "POST",
        body: {
          mfaToken: params.mfaToken,
          code: params.code.trim(),
        },
      },
    );

    if (!data?.token || !data?.user) {
      return { ok: false, error: "Verification failed. Please try again." };
    }

    const session: AuthSession = {
      token: data.token,
      user: data.user,
      signedInAt: new Date().toISOString(),
      remember: params.remember,
    };
    writeRememberedEmail(params.remember ? data.user.email : null);
    writeSession(session);
    return { ok: true, session };
  } catch (error) {
    return { ok: false, error: describeAuthFailure(error) };
  }
}

export async function resendMfaOtpCode(mfaToken: string): Promise<MfaChallengeInfo> {
  return request<MfaChallengeInfo>(ENDPOINTS.auth.mfaResend, {
    method: "POST",
    body: { mfaToken },
  });
}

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
    return session;
  }
}
