# Completed Task: Employee Designation/Role Dropdown (Roles API)

- **Date**: 2026-12-11
- **Task Title**: Company Details — Designation/Role dynamic dropdown driven by the Roles read API
- **Objective**: Populate the employee Designation / Role dropdown (and the System Role dropdown) from the existing Roles read API instead of the bundled `users/details/options` data.

## API used
- Read Roles: `GET /api/v1/permissions/roles` (`ENDPOINTS.permissions.roles`, `fetchRoles()` in `dashboard/src/lib/permissions.ts`). Requires `permissions.view`; the ADMIN role is seeded with all permissions (`backend/prisma/seed/permission.seed.ts`), so the admin-only employee pages can call it. The create-role endpoint already existed as `POST /api/v1/permissions/roles`; a read endpoint already existed alongside it, so no new backend endpoint was required.

## Changes
- `dashboard/src/pages/users/EmployeeDetails.tsx`
  - Added `roleOptions` state loaded via `fetchRoles()` during data load (both create and edit modes), with fallback to `options.roles` if the call fails.
  - Company tab "Designation / Role" is now a `<select>` populated from the Roles API (display via `roleLabel`). A legacy option is kept so an existing saved title that is not in the role list still displays.
  - Personal tab "System Role" dropdown now sources from the same `roleOptions`.
  - Removed the earlier designations-from-options select and custom-designation mode.

## Verification
- `cd dashboard && npm run build` — passed (`tsc -b && vite build`, ~4.00s).
- `cd dashboard && npm run lint` — no diagnostics for `EmployeeDetails.tsx`.

## Notes
- No backend/schema changes were needed; the Roles read API already exists.
- The selected label is stored in the `designation` field; the backend still resolves/records it as before.
