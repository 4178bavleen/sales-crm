# Completed Task — Fix HR Manager Attendance Permissions & Prevent Startup Overwrites

- **Date**: 2026-12-15
- **Objective**: Fix why `HR_MANAGER` could only view their own attendance, align attendance route/UI guards, improve Roles & Permissions save UX, and ensure startup permission sync never re-grants permissions revoked from non-`ADMIN` roles in the UI.
- **Root Cause**:
  1. `ensureAttendancePermissions()` in `backend/src/modules/attendance/attendance.service.ts` only granted full `attendance.*` permissions to `ADMIN` and `SALES_MANAGER`, leaving `HR_MANAGER` with `attendance.view` only.
  2. Startup `ensure*Permissions()` helpers in HRMS modules (`attendance`, `leaves`, `employee-documents`) re-upserted default `role_permissions` for non-`ADMIN` roles on every server restart, which would re-add any permission an admin intentionally removed in **Roles & Permissions**.
  3. `backend/src/modules/attendance/attendance.routes.ts`, `dashboard/src/App.tsx`, and `dashboard/src/components/layout/Sidebar.tsx` checked a narrower subset of attendance permission codes than `canViewAllAttendance`.
  4. `dashboard/src/pages/permissions/RolesAndPermissions.tsx` lacked a sticky unsaved-changes save bar and silently discarded unsaved edits when switching roles.
- **Files Modified**:
  - `backend/src/modules/permission/permission.service.ts`
  - `backend/src/modules/permission/permission.controller.ts`
  - `backend/src/modules/attendance/attendance.service.ts`
  - `backend/src/modules/attendance/attendance.routes.ts`
  - `backend/src/modules/leaves/leave.service.ts`
  - `backend/src/modules/employee-documents/employee-document.service.ts`
  - `dashboard/src/App.tsx`
  - `dashboard/src/components/layout/Sidebar.tsx`
  - `dashboard/src/pages/attendance/Attendance.tsx`
  - `dashboard/src/pages/permissions/RolesAndPermissions.tsx`
  - `.ai/MEMORY.md`
- **Verification**:
  - `cd backend && npm run build`: passed (`prisma generate`, `tsc`, postbuild).
  - Verified against PostgreSQL: revoking `attendance.delete` from `HR_MANAGER` via `replaceRolePermissions` and running `ensureAttendancePermissions()`, `ensureLeavePermissions()`, and `ensureEmployeeDocumentPermissions()` kept `attendance.delete` revoked (`true`), then restored full `attendance.*` permissions on `HR_MANAGER`.
  - Earlier frontend verification (`cd dashboard && npm run build`): passed (`tsc -b && vite build`).
