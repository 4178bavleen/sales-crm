# Completed Task: Company Calendar & Holidays Module (`calendar`)

- **Date Completed**: 2026-12-15
- **Objective**: Create a database-backed `calendar` module (`calendar_events` + `/api/v1/calendar`) visible on both the main Dashboard (`/`) and the `/calendar` page to every employee and admin so everyone can track public holidays, company holidays/events, and their approved leaves.

## Changes Implemented

### Database & Migrations
- `backend/prisma/schema.prisma`: Added `CalendarEventType` enum (`PUBLIC_HOLIDAY`, `COMPANY_HOLIDAY`, `OPTIONAL_HOLIDAY`, `COMPANY_EVENT`) and `CalendarEvent` model (`calendar_events`) with `User` relations.
- `backend/prisma/migrations/20261215173000_add_calendar_events/migration.sql`: Deployed to Neon PostgreSQL (`npx prisma migrate deploy` with `PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=1`) and regenerated Prisma Client.

### Backend (`backend/src/modules/calendar/`)
- `calendar.validation.ts`: Zod v4 schemas for list, overview, create, update, and standard holiday seeding.
- `calendar.service.ts`: CRUD, `/overview` endpoint (year/month events, upcoming holidays, and logged-in user's approved leaves), `seedStandardHolidays(year)`, `logAudit(...)`, and `ensureCalendarPermissions()` (`calendar.view` granted to all roles by default; `calendar.manage` for Admin/HR).
- `calendar.controller.ts` & `calendar.routes.ts`: Mounted at `/api/v1/calendar` in `backend/src/app.ts`.
- `backend/prisma/seed/permission.seed.ts`: Added `calendar.view` and `calendar.manage`.

### Frontend (`dashboard/src/`)
- `types/calendar.ts`, `lib/calendar.ts`, `lib/endpoints.ts`: Added typed client API helpers and `ENDPOINTS.calendar`.
- `App.tsx`, `components/layout/Sidebar.tsx`, `lib/search.ts`: Updated `/calendar` route/sidebar/search permissions to include `calendar.view` so every employee and admin can access it.
- `pages/permissions/RolesAndPermissions.tsx`: Added icon, title, and description for `calendar` permission group.
- `pages/calendar/Calendar.tsx`: Integrated Holidays & Company Events, Approved Leaves, Yearly Holiday List tab, Agenda timeline, and Admin/HR Add/Edit/Delete/Load Standard Holidays controls while keeping Meetings/Tasks conditional on `meetings.view`/`tasks.view`.
- `pages/dashboard/Dashboard.tsx`: Added Holiday/Leave indicators, Holiday agenda filter tab, and an Upcoming Holidays quick strip inside the Dashboard mini-calendar card.

## Verification Results
- `npx prisma validate`: Valid.
- `npx prisma migrate deploy` + `npx prisma generate`: Migration `20261215173000_add_calendar_events` applied; Prisma Client `7.10.1` generated.
- Synced `calendar.view` and `calendar.manage` permissions to PostgreSQL via `ensureCalendarPermissions()`.
- `cd backend && npm run build`: Passed (`prisma generate` + `tsc` + `postbuild`).
- `cd dashboard && npm run build`: Passed (`tsc -b && vite build`, 3.02s).
- `cd dashboard && npx oxlint ...` on all 9 modified frontend files: Passed with 0 errors (9 warnings from pre-existing React Compiler lint rules).
