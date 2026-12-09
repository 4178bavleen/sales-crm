# Completed Task: Unified Add Employee Flow Using Employee Details Tabs

- **Completed Date**: 2026-12-08
- **Status**: COMPLETED
- **Objective**: Route "Add Employee" in Employee Management to `/employees/new` using the 3-tab `EmployeeDetails` layout (Personal Details including System Role & Password, Bank Details, and Company Details), backed by `POST /api/v1/users/details`.

## Changes Implemented

1. **Backend (`backend/src/modules/users/`)**
   - `user-detail.validation.ts`: Added `createEmployeeDetailsSchema` combining `personalDetailsSchema`, `bankDetailsSchema`, `companyDetailsSchema`, `password`, and `roleName`.
   - `user-detail.service.ts`:
     - Extracted `resolveCompanyProfileLinks()` helper shared by `createEmployeeWithDetails()` and `updateCompanyDetails()`.
     - Added `roles` to `getUserDetailOptions()`.
     - Implemented `createEmployeeWithDetails()` to atomically create `User` + `EmployeeProfile` and log audit entry.
   - `user-detail.controller.ts` & `user-detail.routes.ts`: Added `POST /api/v1/users/details` (`createEmployeeWithDetailsHandler`).
   - (Also earlier in session) `backend/src/app.ts`: Configured `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })` so `/uploads/*` assets load cross-origin from the dashboard.

2. **Frontend (`dashboard/src/`)**
   - `types/employeeDetail.ts` & `lib/employeeDetails.ts`: Added `roles` to `EmployeeDetailOptions` and `createEmployeeWithDetails()`.
   - `pages/users/EmployeeDetails.tsx`: Added create mode (`/employees/new`, `/users/new`) across all 3 tabs (Personal + System Role & Password with generate/toggle, Bank, Company), local avatar/ID card staging & upload after creation, and redirect to `/employees/:id`.
   - `pages/users/Users.tsx` & `App.tsx`: Added `/employees/new` and `/users/new` routes (`ProtectedRoute adminOnly`), and wired "Add Employee" button in `Users.tsx` to navigate to `/employees/new`.

## Verification Results
- `cd backend && npm run build`: Passed (exit code `0`).
- `cd dashboard && npm run build`: Passed (exit code `0`).
- `cd dashboard && npx oxlint src/App.tsx src/pages/users/Users.tsx src/pages/users/EmployeeDetails.tsx src/lib/employeeDetails.ts src/types/employeeDetail.ts`: 0 errors, 1 pre-existing warning in `Users.tsx`.
