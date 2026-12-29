# Completed Task — HRMS & Employee-Focused Dashboard

- **Date**: 2026-12-29
- **Status**: COMPLETED

## Summary

Refocused the Admin Executive Dashboard (`/dashboard`) from a sales-generic overview to an Employee & HRMS-first overview alongside a concise Sales & Revenue Pulse section.

## Key Changes

### Backend
- Created `backend/src/modules/dashboard/`:
  - `dashboard.validation.ts` (`dashboardOverviewQuerySchema`)
  - `dashboard.service.ts` (`getHrmsDashboardOverview`): aggregates workforce headcount & department distribution, 14-day attendance trend & today's check-ins, leave requests (pending & on leave today), task summary & overdue backlog, 100-point Best Performer scoring & leaderboard, 6-month payroll trend & slip status, employee document verification counts, and offer letter pipeline stats.
  - `dashboard.controller.ts` (`getDashboardOverviewController`)
  - `dashboard.routes.ts` (`GET /api/v1/dashboard/overview`, protected by `authenticateToken` + `requireAdmin`)
- Mounted `/api/v1/dashboard` in `backend/src/app.ts`.

### Frontend
- Added `dashboard.overview` to `dashboard/src/lib/endpoints.ts`.
- Added `dashboard/src/types/dashboard.ts` and `dashboard/src/lib/dashboard.ts`.
- Rebuilt `dashboard/src/pages/dashboard/Dashboard.tsx`:
  - Top 4 global `StatCard`s: **Total Employees**, **Leave Today**, **Tasks**, and **Present Today**, followed by 4 highlighted global `StatCard`s (`isActive={count > 0}`) for **Full Time**, **Part Time**, **Contract**, and **Intern** with employee count and share %.
  - **Best Performer** spotlight & top-5 leaderboard with interactive **"How It's Decided"** 100-point rubric breakdown (`Attendance 40`, `Tasks 35`, `Engagement 10`, `Sales 15`).
  - **14-Day Attendance Pulse** (with `Leave` + `Absent` combined into a unified `Absent` display in badges, chart, and check-in display) & **Department Headcount**.
  - **Leave Today & Approvals**, **Operations, Tasks & HR Desk** (Check-Ins, Tasks, Doc Reviews, Offer Letters), **Payroll & Salary Disbursement**, **Employee Directory & Recent Joiners**, and a compact **Sales & Revenue Pulse** section.
  - Retained **Calendar & Holidays**, **CelebrationsCard**, **HR Compliance & Status**, and **Audit Logs**.

## Verification
- `cd backend && npm run build`: exited 0 (`prisma generate`, `tsc`, `postbuild`).
- `cd dashboard && npm run build`: exited 0 (`tsc -b && vite build`).
- `cd dashboard && npx oxlint src/pages/dashboard/Dashboard.tsx src/lib/dashboard.ts src/types/dashboard.ts`: 0 errors, 2 warnings (`react(purity)` and `react(set-state-in-effect)` in `Dashboard.tsx`).
- `getHrmsDashboardOverview` live verification (`npx tsx`): returned `totalEmployees: 3` with `employmentTypeBreakdown: { FULL_TIME: 3, PART_TIME: 0, CONTRACT: 0, INTERN: 0 }`.
