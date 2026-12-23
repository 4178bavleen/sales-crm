# Current Task

- **Title**: Dedicated `follow_ups.*` and `daily_calls.*` Permissions
- **Status**: IN_PROGRESS
- **Request**: Add dedicated `follow_ups.*` and `daily_calls.*` permissions in Roles & Permissions and enforce them end-to-end across backend routes and frontend UI.

## Implementation Plan
1. Add `follow_ups.*` (`view`, `viewAll`, `create`, `edit`, `delete`) and `daily_calls.*` (`view`, `viewAll`, `create`) to `backend/prisma/seed/permission.seed.ts`.
2. Create `backend/src/modules/follow-ups/follow-up.routes.ts` and `backend/src/modules/daily-calls/daily-call.routes.ts` with idempotent `syncModulePermissions` startup sync, update `task.controller.ts` & `activity.controller.ts` for `viewAll` and self-service activity/call logging, and mount in `backend/src/app.ts`.
3. Update `dashboard/src/lib/endpoints.ts`, `dashboard/src/App.tsx`, `dashboard/src/components/layout/Sidebar.tsx`, `dashboard/src/lib/search.ts`, and `dashboard/src/pages/permissions/RolesAndPermissions.tsx`.
4. Update `FollowUps.tsx`, `FollowUpDetailDialog.tsx`, `DailyCalls.tsx`, and `WebPhone.tsx` to enforce `hasPermission(...)` and call the dedicated endpoints.
5. Run backend build, frontend build, and `oxlint`, then archive task and update docs.
