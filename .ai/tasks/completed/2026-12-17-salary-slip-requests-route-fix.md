# Current Task

- **Task Title**: Fix salary slip requests 400 error
- **Objective**: Resolve 400 Bad Request on `GET /api/v1/salary-slips/requests` from admin salary slips page.
- **Status**: COMPLETED
- **Background**: Frontend (`dashboard/src/lib/salarySlips.ts`, `dashboard/src/pages/salary-slips/SalarySlips.tsx`) calls `/salary-slips/requests` and `/salary-slips/requests/:id/review`, but backend router lacked these admin routes (only `/my/requests` existed).
- **Scope**: Backend route wiring only.
- **Files / Modules Affected**:
  - `backend/src/modules/salary-slips/salary-slip.routes.ts`
- **Implementation Plan**:
  1. Inspect frontend endpoint usage and backend salary-slip routes/controller/service/validation.
  2. Add missing admin list/review request routes with existing permission guards.
  3. Build backend and report result.
- **Acceptance Criteria**:
  - [x] `GET /api/v1/salary-slips/requests` is routed to `listSalarySlipRequestsController` (permission `salary_slips.view`).
  - [x] `PATCH /api/v1/salary-slips/requests/:id/review` is routed to `reviewSalarySlipRequestController` (`salary_slips.edit|issue`).
  - [x] Backend TypeScript build passes.
- **Progress Checklist**:
  - [x] Verified frontend calls and missing backend routes.
  - [x] Added routes in `salary-slip.routes.ts`.
  - [x] Ran backend build.
- **Testing Results**:
  - `cd backend && npm run build` ✅ (exit 0; `prisma generate` + `tsc` + postbuild copy succeeded)
- **Pending Issues**: None. Manual UI re-test recommended (admin Salary Slips > Requests tab).
- **Final Status**: COMPLETED
