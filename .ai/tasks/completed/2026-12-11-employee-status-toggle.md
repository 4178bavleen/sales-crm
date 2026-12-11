# Completed Task: Employee Status Active/Inactive Toggle

- **Date**: 2026-12-11
- **Task Title**: Employee status Active/Inactive toggle on Employee Management page
- **Objective**: Provide a clear, working Active/Inactive toggle for employees on the Employee Management list (`/employees`).

## Background
`User.isActive` already existed and was enforced at login (`backend/src/modules/auth/auth.service.ts`) and user-management routes (`backend/src/modules/users/user.middleware.ts`). The Employees list previously rendered a clickable status pill, but in the table view clicking it also triggered the row's `navigate()` because the click event was not stopped — so toggling appeared to jump to the detail page.

## Changes
- `dashboard/src/pages/users/Users.tsx`
  - Added a reusable `StatusToggle` switch component (accessible `role="switch"`, `aria-checked`, disabled state, and `Saving…` state).
  - Table view: replaced the status pill with `StatusToggle`; the wrapper stops click propagation so toggling no longer navigates to the detail route.
  - Card/grid view: replaced the status pill with the same `StatusToggle` for consistency.

No schema, API, endpoint, permission, or backend changes were required — `PATCH /api/v1/users/:id` with `{ isActive }` already updates status.

## Verification
- `cd dashboard && npm run build` — passed (`tsc -b && vite build`, built in ~4.29s).
- `cd dashboard && npm run lint` — ran; reported only pre-existing warnings/errors in other files. Only `Users.tsx` diagnostic was the pre-existing `react(set-state-in-effect)` warning at the `loadUsersData` effect; the new `StatusToggle` introduced no lint issues.

## Notes
- Toggling your own account remains disabled (self-protection).
- Backend still blocks login for inactive users and returns 401 on protected user-management routes.
