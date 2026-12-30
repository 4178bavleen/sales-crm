# Completed Task: Attendance IP & Location Tracking Improvements

- **Date**: 2026-12-30
- **Status**: COMPLETED
- **Objective**: Ensure live Vercel and local attendance check-ins/outs reliably capture and display IP addresses, browser GPS coordinates, and Vercel/Cloudflare city/region fallback addresses in Live Tracking.

## Changes Made
- **Backend (`backend/src/modules/attendance/attendance.controller.ts`, `attendance.service.ts`)**:
  - Updated `extractPunchMeta()` to reuse `extractClientIp()` (handles `cf-connecting-ip`, `x-real-ip`, `x-forwarded-for`, etc., and normalizes `::1` -> `127.0.0.1` / `::ffff:` prefix).
  - Added `extractProxyGeo()` reading `x-vercel-ip-city`, `x-vercel-ip-country-region`, `x-vercel-ip-country` (and Cloudflare equivalents) and `resolvePunchGeoAndDevice()` in `attendance.service.ts` so `checkInAddress`/`checkOutAddress`/`AttendanceLog.address` store decoded city/region (annotated with `(IP approx.)` when GPS is absent).
- **Frontend (`dashboard/src/lib/attendance.ts`, `dashboard/src/pages/attendance/AttendanceTrackingView.tsx`)**:
  - Updated `captureOptionalLocation()` to inspect `navigator.permissions.query({ name: 'geolocation' })`: returns `null` immediately when `denied`, waits `6s` when `granted`, and waits `12s` when `prompt` (so users have time to click Allow on the browser location popup instead of timing out at `2.2s`).
  - Updated `AttendanceTrackingView.tsx` to display both Check-In & Check-Out Map links (`In Map` / `Out Map`), IPs (`127.0.0.1 (Local)` for loopback), fallback city/region `address`, and per-punch IP + Map + address inside the expanded `X punches` row.

## Verification Results
- `cd backend && npm run build` — PASS (`prisma generate`, `tsc`, `postbuild`, exit code 0)
- `cd dashboard && npm run build` — PASS (`tsc -b && vite build`, 2685 modules transformed, exit code 0)
- `cd dashboard && npx oxlint src/lib/attendance.ts src/pages/attendance/AttendanceTrackingView.tsx` — PASS (`0` warnings, `0` errors)
