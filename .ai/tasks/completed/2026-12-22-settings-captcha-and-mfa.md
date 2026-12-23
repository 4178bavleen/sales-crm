# Completed Task: Portal Settings — Cloudflare Turnstile CAPTCHA & Email OTP MFA

- **Date**: 2026-12-22
- **Status**: COMPLETED
- **Objective**:
  1. Add Admin-configurable Cloudflare Turnstile CAPTCHA (`turnstileSiteKey`, `turnstileSecretKey`, `captchaEnabled`) and Email OTP Multi-Factor Authentication (`mfaEnabled`, `mfaCodeExpiryMinutes`) in Portal Settings (`/settings`).
  2. Enforce Cloudflare Turnstile verification and Email OTP verification during `/login` when enabled.

## Implementation Summary
- **Prisma Schema & Migrations**:
  - `backend/prisma/schema.prisma`: `SecuritySetting` (`security_settings`: `captchaEnabled`, `turnstileSiteKey`, `turnstileSecretKey`, `mfaEnabled`, `mfaCodeExpiryMinutes`) and `AuthChallenge` (`auth_challenges`: `MFA_LOGIN`, `EMAIL_OTP`).
  - `backend/prisma/migrations/20261222155500_add_security_captcha_mfa/migration.sql`, `20261222161000_simplify_mfa_email_otp_only/migration.sql`, and `20261222162500_add_turnstile_keys/migration.sql` deployed to Neon PostgreSQL.
- **Backend Modules**:
  - `backend/src/modules/security/` (`turnstile.util.ts`, `security.validation.ts`, `security.service.ts`, `security.controller.ts`, `security.routes.ts`): Server-side verification via Cloudflare `siteverify` API, Admin `/api/v1/settings/security` (`GET`/`PUT`) endpoints masking `turnstileSecretKey`, validating Turnstile keys before enabling CAPTCHA and SMTP readiness before enabling Email OTP MFA, and writing `SECURITY_SETTING` audit logs.
  - `backend/src/modules/email/email.service.ts`: `sendMfaOtpEmail()` using configured SMTP settings.
  - `backend/src/modules/auth/` (`auth.routes.ts`, `auth.controller.ts`, `auth.service.ts`, `auth.validation.ts`): `/login-config` (returns `captchaEnabled`, `turnstileSiteKey`, `mfaEnabled`), Turnstile token enforcement on `/login`, and Email OTP MFA (`/mfa/verify`, `/mfa/resend`).
- **Frontend**:
  - `dashboard/src/pages/settings/Settings.tsx`: **Security & Login** tab with Cloudflare Turnstile enable toggle + Site Key + masked Secret Key inputs, Email OTP MFA toggle + expiry minutes, and SMTP readiness alert.
  - `dashboard/src/components/ui/TurnstileWidget.tsx`, `LoginForm.tsx`, and `dashboard/src/pages/login/Login.tsx`: Renders explicit Cloudflare Turnstile widget when enabled (with automatic reset on failed login) and Step-2 Email OTP verification.
  - `dashboard/src/lib/endpoints.ts`, `dashboard/src/lib/auth.ts`, `dashboard/src/types/auth.ts`, `dashboard/src/lib/auditLogs.ts`.

## Verification Results
- `cd backend && npx prisma validate` — PASS
- `cd backend && npx prisma migrate deploy` — PASS (`20261222162500_add_turnstile_keys` applied)
- `cd backend && npm run build` (`prisma generate && tsc`) — PASS
- `cd dashboard && npm run build` (`tsc -b && vite build`) — PASS
- `cd dashboard && npx oxlint ...` — PASS (`0 warnings, 0 errors`)
