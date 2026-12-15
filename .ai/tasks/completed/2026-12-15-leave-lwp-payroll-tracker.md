# Completed Task: Leave Quota Exhaustion -> LWP & Proper Payroll / Employee Salary Tracker

- **Date Completed**: 2026-12-15
- **Objective**: Enforce period-scoped leave quotas (default 1 Casual Leave per month), automatically mark/convert exhausted or excess leave days as LWP (Loss of Pay), compute calendar-day pro-rata LOP deductions in Payroll / Salary Slips (including bulk monthly generation & Admin per-employee payroll breakdown), and provide an employee self-service "My Payroll" monthly salary tracker (hidden from Admin).
- **Status**: COMPLETED

## Changes Implemented

1. **Database & Migration (`backend/prisma/schema.prisma`, `backend/prisma/migrations/20261215153000_add_leave_lwp_tracking/migration.sql`)**:
   - Added `totalDays`, `paidDays`, `lwpDays`, `isLwp`, and `lwpDates` (`Json?`) to `LeaveRequest`.
   - Backfilled existing `hr_leave_requests` rows and updated default untouched `CASUAL` policy from `12 / YEARLY` to `1 / MONTHLY`.
   - Deployed via `prisma migrate deploy` and regenerated Prisma Client.

2. **Backend Leaves (`backend/src/modules/leaves/`)**:
   - Implemented period-aware quota & LWP allocation (`evaluateLeaveQuotaAllocation`, `getPeriodInfo`) supporting `MONTHLY`, `QUARTERLY`, `HALF_YEARLY`, and `YEARLY`.
   - Updated `applyLeave` and `reviewLeave` (re-evaluated inside `prisma.$transaction` on approval) so exhausted/excess days become LWP (`paidDays`, `lwpDays`, `lwpDates`, `Attendance` notes).
   - Added `GET /api/v1/leaves/my/preview` (`previewMyLeaveController`) and updated `getMyLeaveStats` to return period-scoped balances + monthly/yearly LWP day totals, and `getAllLeaves` to attach `approvalPreview` on pending rows.

3. **Backend Payroll & Self-Service (`backend/src/modules/salary-slips/`, `backend/prisma/seed/permission.seed.ts`)**:
   - Added `salary_slips.view_own` permission via `syncModulePermissions` (auto-granted to all roles on creation) and updated `permission.seed.ts`.
   - Replaced `getEmployeeAttendanceSummary` with date-deduplicated `buildPayrollSummaryFromRecords` calculating `lwpLeaveDays`, `absentDays`, `halfDays`, `lopDays`, `paidDays`, `perDayRate` (`salary / daysInMonth`), `lopDeduction`, `estimatedNetPay`, pending LWP impact, and event breakdown.
   - Enriched `getSalarySlipOptions` with per-employee `payrollSummary` for the selected month/year.
   - Added `POST /api/v1/salary-slips/generate-monthly` (`generateMonthlyPayroll`) and `POST /api/v1/salary-slips/:id/sync-lop` (`syncSalarySlipLop`).
   - Added self-service endpoints `GET /api/v1/salary-slips/my/tracker`, `GET /api/v1/salary-slips/my`, `GET /api/v1/salary-slips/my/:id` and admin breakdown endpoint `GET /api/v1/salary-slips/employee-tracker`.

4. **Frontend (`dashboard/`)**:
   - Updated `ApplyLeaveModal.tsx` and `Leaves.tsx` with live LWP/salary deduction previews, period-accurate quota cards, LWP badges, manager LWP approval previews, and role-appropriate payroll shortcut (`Manage Payroll` for Admin, `My Salary Tracker` for employees).
   - Updated `AddSalarySlip.tsx` (`applyLopDeductionToItems`) to auto-add/update `"Loss of Pay (LWP)"` deduction on attendance sync.
   - Upgraded `SalarySlips.tsx` ("Payroll & Salary Slips") with Base Salary, Payable/LOP days, Est. Net Pay columns, `"Track"` employee breakdown modal, `"Sync LOP"` on Draft slips, and `"Generate <Month> Payroll"` bulk action.
   - Created `dashboard/src/pages/salary-slips/MyPayroll.tsx` at `/my-payroll` (hidden from `ADMIN` in `Sidebar.tsx` and `search.ts`) so employees can track live monthly salary, leave quotas, LWP deductions, and issued/paid salary slips.

## Verification Results

- `cd backend && npx prisma validate && npm run build`: **Passed** (0 TypeScript errors).
- `cd dashboard && npm run build`: **Passed** (`tsc -b && vite build` succeeded in 6.21s).
- `cd dashboard && npx oxlint` on all 10 modified/created frontend files: **0 errors** (7 warnings).
- Compiled backend service check against Neon DB: verified `CASUAL` policy = `1 / MONTHLY`, `salary_slips.view_own` assigned to all 6 roles, `userId: 8` Dec 2026 Casual stat = `1/1 used, 0 remaining`, 2-day Dec request preview after exhaustion = `0 Paid, 2 LWP`, `estimatedLopDeduction: 59.35` (`920 / 31 * 2`), and Dec payroll tracker = `31/31 paidDays, 0 lopDays, estimatedNetPay: 920`.
