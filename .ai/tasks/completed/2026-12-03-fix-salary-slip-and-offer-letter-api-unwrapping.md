# Completed Task: Fix Backend Designation/Employee Fetching & API Response Unwrapping

- **Task Title**: Fix Backend Designation/Employee Fetching & API Response Unwrapping in Salary Slips and Offer Letters
- **Completed Date**: 2026-12-03
- **Status**: COMPLETED
- **Root Causes**:
  1. `dashboard/src/lib/api.ts` `request<T>()` unwraps `payload.data` automatically, so `res.data` in `salarySlips.ts` and `offerLetters.ts` returned `undefined` for options, stats, items, create, update, duplicate, and status calls.
  2. `listSalarySlipsController` and `listOfferLettersController` returned `{ success: true, data, pagination }`, causing `request()` to strip `pagination` when unwrapping `.data`.
  3. `getSalarySlipOptions` / `getOfferLetterOptions` filtered `isActive: true` instead of `deletedAt: null` like `Employee Management`.
- **Files Modified**:
  - `backend/src/modules/salary-slips/salary-slip.controller.ts`, `backend/src/modules/salary-slips/salary-slip.service.ts`
  - `backend/src/modules/offer-letters/offer-letter.controller.ts`, `backend/src/modules/offer-letters/offer-letter.service.ts`
  - `dashboard/src/lib/salarySlips.ts`, `dashboard/src/lib/offerLetters.ts`
  - `.ai/MEMORY.md`
- **Verification Results**:
  - `cd backend && npm run build`: `prisma generate` and `tsc` passed.
  - Verified compiled `getSalarySlipOptions()` & `getOfferLetterOptions()` return all 5 non-deleted employees (`Gabrial Deora`, `admin`, `bavleen`, `bavleen`, `bavleen kaur`) and all 6 backend roles/designations (`ADMIN`, `DEVELOPER`, `HR_MANAGER`, `REPORT_VIEWER`, `SALES_EMPLOYEE`, `SALES_MANAGER`).
  - `cd dashboard && npm run build`: `tsc -b && vite build` passed.
  - Targeted `oxlint` on `src/lib/salarySlips.ts`, `src/lib/offerLetters.ts`, `src/pages/salary-slips`, `src/pages/offer-letters`: 0 errors, 2 warnings (`react(set-state-in-effect)`).
