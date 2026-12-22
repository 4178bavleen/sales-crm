# Completed Task: Remember Me on This Device & Cross-Tab Session Sync

- **Date**: 2026-12-22
- **Status**: COMPLETED
- **Objective**:
  1. Implement functional "Remember me on this device" persistence (`localStorage` + remembered email when checked; tab-isolated `sessionStorage` when unchecked).
  2. Prevent stale in-memory Admin tokens across tabs via `storage` event synchronization and reactive `useSession()` checks.
  3. Audit backend `auth` & `audit` attribution paths.

## Findings & Implementation
- **Backend Verification**:
  - Verified `backend/src/modules/auth/auth.controller.ts` (`login` logs `actorId: result.user.id` directly from `loginUser`), `backend/src/modules/auth/auth.middleware.ts` (`authenticateToken` sets `req.user` and `ctx.actorId = user.id` from the verified JWT), and `backend/src/modules/audit/audit.service.ts` (`logAudit` resolves `input.actorId ?? ctx?.actorId ?? null` and joins `actor`).
  - Previously, `dashboard/src/lib/auth.ts` ignored `remember: false` (always writing to `localStorage`) and cached the session in memory per tab without listening to `storage` events. If Admin and Employee were tested in the same browser/tabs, a tab could keep a stale in-memory Admin token or pick up Admin's overwritten `localStorage` token, causing subsequent requests to authenticate as Admin.
- **Frontend Updates**:
  - `dashboard/src/lib/auth.ts`: Added `getRememberedEmail()` (`salesflow.rememberedEmail` in `localStorage`), persisted `salesflow.session` in `localStorage` when `remember === true` or tab-scoped `sessionStorage` when `remember === false`, and added a `window` `"storage"` listener to keep `cached` aligned across tabs.
  - `dashboard/src/components/ui/LoginForm.tsx`: Updated checkbox label to `"Remember me on this device"` and pre-fills email from `getRememberedEmail()`.
  - `dashboard/src/components/auth/RequireAuth.tsx` & `dashboard/src/pages/audit-logs/AuditLogs.tsx`: Switched to reactive `useSession()` (and moved hooks above the `!isAdmin` return in `AuditLogs.tsx`).

## Verification Results
- `cd dashboard && npm run build` (`tsc -b && vite build`) — PASS (`✓ built in 2.92s`)
- `cd dashboard && npx oxlint src/lib/auth.ts src/lib/useSession.ts src/components/ui/LoginForm.tsx src/components/auth/RequireAuth.tsx src/pages/audit-logs/AuditLogs.tsx` — PASS (`Found 0 warnings and 0 errors.`)
