# Completed Task: Attendance Tab Permissions & Parameters

- **Date**: 2026-12-31
- **Status**: COMPLETED

## Summary

Added dedicated RBAC permissions (`attendance.tracking`, `attendance.monthly`, `attendance.report`), enforced backend route and viewer-scope checks across Live Tracking, Monthly Matrix, and Attendance Report, gated the tabs in `Attendance.tsx` with automatic fallback to the first permitted tab, and exposed complete filter parameters (`departmentId`, `userId`, `workMode`, `sessionState`, `Reset`) per view.

## Modified & Added Files

- `backend/prisma/seed/permission.seed.ts`
- `backend/src/modules/attendance/attendance.validation.ts`
- `backend/src/modules/attendance/attendance.routes.ts`
- `backend/src/modules/attendance/attendance.service.ts`
- `dashboard/src/types/attendance.ts`
- `dashboard/src/lib/attendance.ts`
- `dashboard/src/App.tsx`
- `dashboard/src/components/layout/Sidebar.tsx`
- `dashboard/src/pages/permissions/RolesAndPermissions.tsx`
- `dashboard/src/pages/attendance/Attendance.tsx`
- `dashboard/src/pages/attendance/AttendanceTrackingView.tsx`
- `dashboard/src/pages/attendance/AttendanceMonthlyView.tsx`
- `dashboard/src/pages/attendance/AttendanceReport.tsx`

## Verification

- `cd backend && npm run build` (`prisma generate && tsc` + `postbuild`): passed (`exit 0`).
- `cd dashboard && npm run build` (`tsc -b && vite build`): passed (`exit 0`, built in 6.49s).
- `cd dashboard && npx oxlint src/types/attendance.ts src/lib/attendance.ts src/App.tsx src/components/layout/Sidebar.tsx src/pages/permissions/RolesAndPermissions.tsx src/pages/attendance/Attendance.tsx src/pages/attendance/AttendanceTrackingView.tsx src/pages/attendance/AttendanceMonthlyView.tsx src/pages/attendance/AttendanceReport.tsx`: passed (`exit 0`, 0 errors, 4 warnings).
