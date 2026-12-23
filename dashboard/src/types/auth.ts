// Domain types for the Login, Cloudflare Turnstile & Email OTP MFA features.

export type LoginSecurityConfig = {
  captchaEnabled: boolean;
  turnstileSiteKey: string | null;
  mfaEnabled: boolean;
};

export type LoginFormValues = {
  email: string;
  password: string;
  remember: boolean;
  turnstileToken?: string;
};

/** The signed-in user as the API returns it (`auth.service.ts`). */
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  avatarPath?: string | null;
  role: string;
  permissions?: string[];
};

export type MfaChallengeInfo = {
  mfaToken: string;
  maskedEmail: string;
  expiresInMinutes: number;
};

/** Response body of POST /auth/login. */
export type LoginResponse =
  | {
      mfaRequired?: false;
      token: string;
      user: AuthUser;
    }
  | ({
      mfaRequired: true;
    } & MfaChallengeInfo);

/** Response body of GET /auth/me. */
export type MeResponse = {
  user: AuthUser;
};

export type AuthSession = {
  token: string;
  user: AuthUser;
  signedInAt: string;
  remember: boolean;
};

export type LoginFormProps = {
  onSubmit: (values: LoginFormValues) => void;
  error?: string;
  pending?: boolean;
  captchaEnabled?: boolean;
  turnstileSiteKey?: string | null;
  turnstileResetSignal?: number;
};
