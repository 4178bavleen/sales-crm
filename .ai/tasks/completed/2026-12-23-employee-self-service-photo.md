# Completed Task: Employee Self-Service Photo Upload

- **Date**: 2026-12-23
- **Status**: COMPLETED
- **Objective**: Allow employees to upload, change, and remove their profile photo from the employee portal (`/profile` and `/employee-documents`), persist avatar images reliably across local and serverless deployments, and display them across the application shell and employee management views.

## Implementation Summary
- **Prisma Schema & Migration**:
  - `backend/prisma/schema.prisma`: Added `avatarData Bytes?` and `avatarMimeType String?` to `EmployeeProfile`.
  - `backend/prisma/migrations/20261223104000_add_employee_avatar_data/migration.sql`: Deployed to Neon PostgreSQL; regenerated Prisma Client.
- **Backend**:
  - `backend/src/modules/users/user-detail.service.ts` & `user-detail.controller.ts` & `user-detail.routes.ts`: Added shared JPG/PNG/WEBP validation, 5 MB Multer error handling, disk + PostgreSQL `avatarData` persistence, old file cleanup, audit logging, and `DELETE /:id/details/avatar` for Admin. Excluded `avatarData`/`avatarMimeType` from JSON `detailSelect`.
  - `backend/src/modules/auth/auth.service.ts`, `auth.controller.ts`, `auth.routes.ts`: Included `avatarPath` in login/MFA/me `AuthUser` responses, expanded `GET /api/v1/auth/me` with safe employee profile summary fields, and added self-service `POST /api/v1/auth/me/avatar` and `DELETE /api/v1/auth/me/avatar`.
  - `backend/src/modules/users/user.service.ts`: Included `employeeProfile.avatarPath` in `getUsers` and `getUserById`.
  - `backend/src/app.ts`: Added PostgreSQL `avatarData` fallback handler on `GET /uploads/employee-avatars/:filename` after static `/uploads`.
- **Frontend**:
  - `dashboard/src/lib/endpoints.ts`, `dashboard/src/lib/profile.ts`, `dashboard/src/lib/employeeDetails.ts`, and `dashboard/src/types/{auth,profile,user,avatar}.ts`: Added `resolveUploadUrl()`, `/auth/me/avatar` endpoints, client-side `validateProfilePhotoFile()`, `uploadMyAvatar()`, `removeMyAvatar()`, and session sync via `updateSessionUser()`.
  - `dashboard/src/components/ui/Avatar.tsx`: Added optional `src` image rendering with automatic fallback to initials on error.
  - `dashboard/src/pages/profile/Profile.tsx`: Added self-service profile photo upload/change/remove UI, feedback banners, and employment summary fields.
  - `dashboard/src/pages/employee-documents/EmployeeDocuments.tsx`: Added a self-service **Profile Photo** card above the Required Documents Checklist when `!canManageAll`.
  - `dashboard/src/components/layout/Topbar.tsx`, `dashboard/src/components/layout/Sidebar.tsx`, `dashboard/src/pages/users/EmployeeDetails.tsx`, `dashboard/src/pages/users/Users.tsx`, `dashboard/src/components/ui/UserDetailDialog.tsx`: Rendered employee photos consistently and linked the sidebar profile card to `/profile`.

## Verification Results
- `cd backend && npx prisma migrate deploy && npx prisma generate` — PASS (`20261223104000_add_employee_avatar_data` applied, Prisma Client 7.10.1 generated)
- `cd backend && npm run build` — PASS (`tsc` + `postbuild` completed cleanly)
- `cd dashboard && npm run build` — PASS (`tsc -b && vite build` built 2638 modules cleanly)
- `cd dashboard && npx oxlint ...` (11 directly updated/created frontend files) — PASS (`Found 0 warnings and 0 errors`; pre-existing `set-state-in-effect` warnings remain in `Sidebar.tsx`, `Topbar.tsx`, `Users.tsx`, `EmployeeDocuments.tsx`)
