# Completed Task — Celebration Wish Card Templates & Generator

- **Date**: 2026-12-28
- **Status**: COMPLETED

## Summary of Changes
- **Prisma Schema & Migration**:
  - `backend/prisma/schema.prisma`: Added `CelebrationTemplateType` (`BIRTHDAY`, `WORK_ANNIVERSARY`) and `CelebrationTemplate` (`celebration_templates`) with `imageData Bytes?`, `imagePath`, `milestoneYear`, and photo/name/message layout & style fields.
  - `backend/prisma/migrations/20261228133500_add_celebration_templates/migration.sql`: Applied cleanly via `npx prisma migrate deploy` + `npx prisma generate`.
- **Backend API & Binary Image Serving**:
  - `backend/src/modules/calendar/wish-template.validation.ts`, `wish-template.service.ts`, `wish-template.controller.ts`, `calendar.routes.ts`: Added CRUD for wish templates (`/api/v1/calendar/wish-templates`), employee picker endpoint (`/api/v1/calendar/wish-templates/employees`), and employee photo upload helper (`/api/v1/calendar/wish-templates/employees/:userId/photo`).
  - `backend/src/app.ts`: Added PostgreSQL-backed `/uploads/celebration-templates/:filename` serving alongside `/uploads/employee-avatars/:filename`.
- **Frontend Wish Studio & Canvas Generator**:
  - `dashboard/src/lib/endpoints.ts`, `dashboard/src/types/calendar.ts`, `dashboard/src/lib/calendar.ts`: Added wish template APIs, milestone ordinal/placeholder resolution, best-template matching, and starter PNG template generator.
  - `dashboard/src/components/ui/WishCardCanvas.tsx`: Added HTML5 Canvas poster composer supporting uploaded template frames, employee photo cropping (circle/rounded/square, zoom/pan), name & wrapped wish text, interactive drag-to-position layout editing, and PNG download/clipboard copy.
  - `dashboard/src/pages/calendar/ManageGreetings.tsx`, `dashboard/src/components/layout/Sidebar.tsx`, `dashboard/src/App.tsx`, `dashboard/src/lib/search.ts`: Added a dedicated **Manage Greetings** sidebar section with a single **Greetings & Templates** page (`/greetings`) where Admin uploads Birthday & Work Anniversary templates (with drag-to-position layout modal) and every upcoming birthday/anniversary automatically renders a ready-to-download PNG greeting card pulling the employee's name and profile photo (with inline photo upload & direct wish support), while keeping `/calendar` focused (`Month | Agenda | Holidays`).

## Verification
- `cd backend && npm run build`: Exited 0 (`prisma generate && tsc`).
- `cd dashboard && npx oxlint src/components/layout/Sidebar.tsx src/App.tsx src/lib/search.ts src/pages/calendar/ManageGreetings.tsx src/pages/calendar/Calendar.tsx src/components/ui/WishCardCanvas.tsx`: Exited 0 (0 errors, 6 warnings).
- `cd dashboard && npm run build` (`tsc -b && vite build`): Exited 0 (`✓ 2646 modules transformed`, built in `3.36s`).
