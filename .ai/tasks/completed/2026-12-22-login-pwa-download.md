# Completed Task: Login Page PWA Download Card

- **Date**: 2026-12-22
- **Status**: COMPLETED
- **Objective**: Surface a PWA download/install card directly on the login page (`dashboard/src/pages/login/Login.tsx` / `LoginForm.tsx`).

## Implemented
- **`dashboard/src/lib/pwa.ts` & `dashboard/src/lib/usePwaInstall.ts`**:
  - Centralized `beforeinstallprompt`, `appinstalled`, and `(display-mode: standalone)` change tracking at module load so install events are never missed before mount.
  - Added `promptPwaInstall()`, `isAppleMobileDevice()`, and the `usePwaInstall()` React hook (`useSyncExternalStore`).
- **`dashboard/src/components/pwa/LoginPwaInstall.tsx`**:
  - Added a compact PWA install card (`Download Sales CRM App` + `Install App` button) rendered inside `dashboard/src/components/ui/LoginForm.tsx` above the footer.
  - Triggers the native browser install prompt when available, shows browser/iOS Safari install instructions when `beforeinstallprompt` is unavailable, shows a confirmation state on `appinstalled`, and hides automatically in standalone mode.
- **`dashboard/src/components/pwa/PwaPrompts.tsx`**:
  - Refactored to consume `usePwaInstall()` and suppress the duplicate floating install toast on `/login`.
- **`dashboard/src/pages/login/login-responsive.css`**:
  - Added compact height-breakpoint rules for `.login-pwa-install` on short viewports.

## Verification Results
- `cd dashboard && npm run build` (`tsc -b && vite build`) — PASS
- `cd dashboard && npx oxlint src/lib/pwa.ts src/lib/usePwaInstall.ts src/components/pwa/LoginPwaInstall.tsx src/components/pwa/PwaPrompts.tsx src/components/ui/LoginForm.tsx src/pages/login/Login.tsx` — PASS (`Found 0 warnings and 0 errors.`)
- `cd dashboard && npm run lint` (repo-wide `oxlint`) — Exited with code 1 due to pre-existing warnings/errors in unrelated files (`Found 131 warnings and 46 errors` across 191 files); 0 warnings/errors in modified files.
