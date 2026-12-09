# Completed Task: Remove Generate Offer Letter from Sidebar & Ensure Employee Details Auto-Fetch

- **Date**: 2026-12-09
- **Status**: COMPLETED

## Objective
Remove "Generate Offer Letter" from the sidebar navigation so offer letters are generated from the All Offer Letters page, and ensure clicking Generate for a particular employee opens the generation page with all available employee details fetched and populated.

## Files Modified
- `dashboard/src/components/layout/Sidebar.tsx`: Removed the "Generate Offer Letter" (`/offer-letters/new`) link from the `OFFER LETTERS` sidebar section, leaving only "All Offer Letters" (`/offer-letters`).
- `backend/src/modules/offer-letters/offer-letter.service.ts`: Updated `getOfferLetterOptions()` to include primary `EmployeePhone` fallback when `User.phone` is null.
- `dashboard/src/pages/offer-letters/GenerateOfferLetter.tsx`:
  - Show `loadingRecord` state (`"Fetching employee details..."`) while fetching employee options when `employeeId` query param is present.
  - Added `inferEmploymentType()` to map `emp.workLocation` to `employmentType` (`ON_SITE` | `WORK_FROM_HOME` | `REMOTE`).
  - Preserved default `salaryAmount`, `joiningDate`, and `workingHours` when unset on the employee profile instead of overwriting them with empty/zero values.

## Verification Results
- `cd backend && npm run build`: Passed (exit code 0).
- `cd dashboard && npm run build`: Passed (exit code 0; `tsc -b && vite build`).
- `cd dashboard && npx oxlint src/components/layout/Sidebar.tsx src/pages/offer-letters/GenerateOfferLetter.tsx src/pages/offer-letters/OfferLetters.tsx`: Passed with 0 errors and 2 pre-existing warnings (`react(set-state-in-effect)` in `Sidebar.tsx` and `OfferLetters.tsx`).
