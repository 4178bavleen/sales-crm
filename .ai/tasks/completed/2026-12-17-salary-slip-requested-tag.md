# Current Task

- **Task Title**: Show "Requested" tag in salary slip employee list
- **Objective**: Mark employees as "Requested" on payroll/salary-slip employee matrix when they have a pending salary-slip request for the selected month/year.
- **Status**: COMPLETED
- **Background**: `SalarySlips.tsx` already fetched salary slip requests but only showed them in the Requests tab.
- **Scope**: Frontend-only UI change.
- **Files / Modules Affected**:
  - `dashboard/src/pages/salary-slips/SalarySlips.tsx`
- **Implementation Plan**:
  1. Derive pending request keys (`employeeId-month-year`) from `slipRequests`.
  2. Render a "Requested" badge in the employee payroll matrix for matching selected period (both when a slip exists and when not generated yet).
  3. Build dashboard.
- **Acceptance Criteria**:
  - [x] Employee rows show `Requested` tag when a pending request exists for selected month/year.
  - [x] Dashboard build passes.
- **Progress Checklist**:
  - [x] Added pending-request lookup derived from fetched requests.
  - [x] Rendered badge in employee matrix cells.
  - [x] Ran dashboard build.
- **Testing Results**:
  - `cd dashboard && npm run build` ✅ (exit 0; Vite build succeeded)
- **Pending Issues**: None. Manual UI check recommended on `/salary-slips` (Employees Payroll tab, month with pending requests).
- **Final Status**: COMPLETED
