# Completed Task: In-App Direct Messaging Module

- **Date**: 2026-12-24
- **Status**: COMPLETED
- **Objective**: Add in-app 1-on-1 direct messaging inside the CRM so Admin and employees can message and reply to each other (without broadcast or group chat UI).

## Implementation Summary
- **Prisma Schema & Migration**:
  - `backend/prisma/schema.prisma`: Added `ConversationType`, `Conversation`, `ConversationParticipant` (per-user `lastReadAt`), and `Message` (`deletedAt` soft delete).
  - `backend/prisma/migrations/20261224153000_add_internal_messaging/migration.sql`: Applied to Neon PostgreSQL and verified with `npx prisma migrate status`.
- **Backend (`backend/src/modules/messages/`)**:
  - `message.validation.ts`, `message.service.ts`, `message.controller.ts`, `message.routes.ts`: Direct messaging endpoints under `/api/v1/messages` (`options`, `unread-count`, `conversations`, `direct`, `conversations/:id`, `conversations/:id/messages`, `conversations/:id/read`, `DELETE /:messageId`), scoped to `type: 'DIRECT'`, with `ensureMessagePermissions()` (`messages.view`, `messages.send`, and cleanup of `messages.broadcast`).
  - Mounted in `backend/src/app.ts`; seeded permissions in `backend/prisma/seed/permission.seed.ts`.
- **Frontend**:
  - `dashboard/src/types/message.ts`, `dashboard/src/lib/messages.ts`, `dashboard/src/lib/endpoints.ts`: Direct messaging types, API wrappers, and endpoints.
  - `dashboard/src/pages/messages/Messages.tsx`: Split-pane direct messaging UI with search, `New Chat` modal, 8-second thread/list polling, and delete own/admin message.
  - `dashboard/src/context/NotificationContext.tsx`, `dashboard/src/components/layout/Sidebar.tsx`, `dashboard/src/components/layout/Topbar.tsx`, `dashboard/src/App.tsx`, `dashboard/src/lib/search.ts`, `dashboard/src/pages/permissions/RolesAndPermissions.tsx`: Added `/messages` route, Sidebar & Topbar unread badges, global search entry, and RBAC UI labels.

## Verification Results
- `cd backend && npm run build` — PASS (`prisma generate`, `tsc`, `postbuild`)
- `cd dashboard && npm run build` — PASS (`tsc -b && vite build`, 2642 modules)
- `cd dashboard && npx oxlint` (modified/created files) — PASS (`0` errors)
