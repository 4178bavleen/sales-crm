# Project Memory — Sales CRM & HRMS (`Vibrantick Infotech Solutions`)

> Stable, reusable project knowledge verified against the codebase. Update only when lasting facts change; do not use as a chronological activity log.

## 1. Project Purpose

Internal Sales CRM & HRMS web application for managing the full sales lifecycle (leads, follow-ups, contacts, companies, customers, deals pipeline, proposals, invoices, expenses, targets, reports) alongside HR operations (employees, attendance, leave requests/policies, offer letters) and RBAC administration.

- **Applications present in repo**: Web dashboard (`dashboard/`) + REST API backend (`backend/`). There are no desktop or mobile apps in this repository.

## 2. Technology Stack & Key Dependencies

### Backend (`backend/package.json`)
- **Runtime & Language**: Node.js `22.x`, TypeScript (`^7.0.2`), `"type": "commonjs"` (`moduleResolution: nodenext` / `.js` relative import specifiers in TS source).
- **Web Framework & Realtime**: Express `^5.3.0` (`helmet`, `cors`, `cookie-parser`), Socket.IO (`socket.io` attached in `server.ts` via `backend/src/realtime/socket.ts`).
- **ORM & Database**: PostgreSQL (hosted on Neon) via Prisma `^7.10.1` (`@prisma/client`, `@prisma/adapter-pg`, `pg`, `backend/prisma.config.ts`). Generated client outputs to `backend/src/generated/prisma`.
- **Auth & Security**: `jsonwebtoken` (`7h` access token), `bcryptjs`.
- **Validation**: `zod` (`^4.6.7`).
- **Files, Docs & Integrations**: `multer` (uploads), `pdfkit` (PDF generation), `xlsx` (Excel/CSV import & export), `nodemailer` (SMTP email).
- **Scripts**:
  - `npm run dev` (`tsx watch src/server.ts`)
  - `npm run build` (`prebuild`: `prisma generate`, `build`: `tsc`)
  - `npm run start` (`node dist/server.js`)
  - `npm run db:validate`, `npm run db:generate`, `npm run db:deploy`, `npm run db:status`, `npm run db:seed` (`tsx prisma/seed/index.ts`)
  - `npm test` (placeholder: exits with code 1; no automated test suite configured)

### Frontend (`dashboard/package.json`)
- **Framework**: React `^19.3.1`, React Router `^7.18.4` (`BrowserRouter`), Vite `^8.3.4`, TypeScript `~7.0.2`.
- **Styling & Icons**: Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), `lucide-react`.
- **Data, Realtime & Forms**: `@tanstack/react-query`, `axios` (available, though primary wrapper is `fetch` in `dashboard/src/lib/api.ts`), `socket.io-client` (`dashboard/src/lib/socket.ts`), `react-hook-form`, `@hookform/resolvers`, `zod`, `recharts`, `xlsx`.
- **Scripts**:
  - `npm run dev` (`vite`)
  - `npm run build` (`tsc -b && vite build`)
  - `npm run lint` (`oxlint`)
  - `npm run preview` (`vite preview`)

## 3. Repository Layout & Important Paths

| Path | Responsibility |
|---|---|
| `backend/src/app.ts` | Express app configuration, CORS, `/uploads` static serving, and `/api/v1/*` route mounting |
| `backend/src/server.ts` | Local/persistent server startup, DB connection, Socket.IO attachment, and background reminder scheduler |
| `backend/src/realtime/socket.ts` | Authenticated Socket.IO server (`user:<id>` rooms, `message:new`, `message:deleted`, `conversation:read`, `typing:*`) |
| `backend/api/index.js` | Vercel serverless entry point wrapping compiled `dist/app.js` |
| `backend/src/config/env.ts` | Zod-validated environment variables (`NODE_ENV`, `PORT`, `DATABASE_URL`, `FRONTEND_URL`, `JWT_SECRET`) |
| `backend/src/config/database.ts` | Shared `PrismaClient` instance using `@prisma/adapter-pg` |
| `backend/src/common/` | `AsyncLocalStorage` request context (`request-context.ts`), `AppError` (`AppErrors.ts`), error/logger/404 middleware, and `reminder-scheduler.service.ts` |
| `backend/src/modules/` | Feature modules (32 directories — see Section 4) |
| `backend/prisma/schema.prisma` | Complete PostgreSQL schema (CRM, Finance, HRMS, Calendar, Offer Letters, Salary Slips, Messaging, Settings, Audit) |
| `backend/prisma/migrations/` | Versioned SQL migrations (40 migrations as of `20261224153000_add_internal_messaging`) |
| `backend/prisma/seed/` | Seed scripts (`index.ts`, `role.seed.ts`, `permission.seed.ts`, `admin.seed.ts`, `leadSource.seed.ts`, `pipelineStage.seed.ts`, `target.seed.ts`) |
| `dashboard/src/App.tsx` | All client routes and `RequireAuth` / `ProtectedRoute` wrappers |
| `dashboard/src/components/layout/Sidebar.tsx` | Collapsible navigation sections and permission-filtered links |
| `dashboard/src/components/auth/ProtectedRoute.tsx` | `hasPermission(...)` helper and route guard |
| `dashboard/src/lib/endpoints.ts` | Single source of truth for API paths (`VITE_API_URL`) |
| `dashboard/src/lib/api.ts` | Fetch wrapper (`request<T>`) and `ApiError` |
| `dashboard/src/lib/auth.ts` | Session storage (`localStorage` key `salesflow.session`) and `useSyncExternalStore` subscription |
| `dashboard/src/lib/search.ts` | Global search (`SYSTEM_PAGES` + cross-module queries) |
| `dashboard/src/pages/` | Feature page directories (31 directories) |
| `docs/PROJECT_FLOW.md` | Older user/developer guide (note: some sections predate newer modules; verify against code) |

## 4. Application Modules

Backend modules under `backend/src/modules/`:
- **Access & Users**: `auth`, `permission`, `users` (`user.routes.ts` + `user-detail.routes.ts`), `audit`, `security`
- **Sales & CRM**: `leads`, `contacts`, `customers`, `deals`, `products-services`, `proposals`, `tasks`, `activities`, `meetings`, `targets`, `reports`, `documents`
- **Finance**: `invoices`, `expenses`
- **HRMS, Calendar, Offer Letters & Salary Slips**: `attendance`, `leaves`, `calendar`, `employee-documents`, `offer-letters`, `salary-slips`, `dashboard` (admin executive HRMS + sales overview)
- **Messaging & Integrations**: `messages`, `notifications`, `email`, `whatsapp`, `facebook`

Frontend page folders under `dashboard/src/pages/`:
- `login`, `dashboard`, `leads`, `follow-ups`, `daily-calls`, `tasks`, `meetings`, `calendar`, `contacts`, `customers`, `deals`, `products-services`, `proposals`, `targets`, `reports`, `documents`, `invoices`, `payments`, `expenses`, `attendance`, `leaves`, `employee-documents`, `offer-letters`, `salary-slips`, `users`, `permissions`, `audit-logs`, `messages`, `notifications`, `settings`, `profile`.

## 5. Database & Data Modeling Patterns

- **Employees**: There is **no standalone `Employee` table**. Employees are stored in `User` (`users`) paired 1-to-1 with `EmployeeProfile` (`employee_profiles`), plus `EmployeePhone` (`employee_phones`), `HrDepartment` (`hr_departments`), `HrDesignation` (`hr_designations`), `Attendance` (`hr_attendance`), `LeaveRequest` (`hr_leave_requests` with `totalDays`, `paidDays`, `lwpDays`, `isLwp`, `lwpDates`), `LeaveTypePolicy` (`leave_type_policies`; `CASUAL` defaults to `1` per `MONTHLY`), `PayrollRecord` (`hr_payroll_records`), and `EmployeeDocument` (`hr_employee_documents`).
- **Offer Letters**: Normalized across `OfferLetter` (`offer_letters`), `OfferLetterClause` (`offer_letter_clauses`), and `OfferLetterStatusHistory` (`offer_letter_status_history`), linked to `User`, `HrDepartment`, and `HrDesignation`.
- **Salary Slips & Payroll**: Normalized across `SalarySlip` (`salary_slips`), `SalarySlipItem` (`salary_slip_items`), and `SalarySlipStatusHistory` (`salary_slip_status_history`), linked to `User`, `HrDepartment`, and `HrDesignation`. Monthly payroll computes calendar-day pro-rata LOP (`monthlySalary / daysInMonth * lopDays`, deduplicating LWP leave dates against `Attendance` `ABSENT`/`HALF_DAY`), supports bulk monthly slip generation (`/api/v1/salary-slips/generate-monthly`), and provides employee self-service tracking (`/my-payroll` via `salary_slips.view_own`, hidden for `ADMIN` in sidebar/search).
- **Employee Documents**: Stored in `EmployeeDocument` (`hr_employee_documents`) with PostgreSQL binary persistence (`fileData Bytes?`, max 10 MB) and optional `filePath` fallback so uploads persist across Vercel serverless cold starts as well as VPS deployments, plus `EmployeeDocumentVerificationStatus` (`PENDING`, `VERIFIED`, `REJECTED`). Required/requested document lists are configured by Admin in `EmployeeDocumentRequirement` (`hr_employee_document_requirements`) and surfaced on both the Admin checklist and Employee Self-Service portal.
- **Company Calendar & Holidays**: Stored in `CalendarEvent` (`calendar_events`, enum `CalendarEventType`: `PUBLIC_HOLIDAY`, `COMPANY_HOLIDAY`, `OPTIONAL_HOLIDAY`, `COMPANY_EVENT`) with `/api/v1/calendar` (`calendar.view` auto-granted to all roles, `calendar.manage` for Admin/HR). Celebration wish poster templates (`BIRTHDAY`, `WORK_ANNIVERSARY` with optional `milestoneYear`) are stored in `CelebrationTemplate` (`celebration_templates`) with PostgreSQL binary persistence (`imageData Bytes?`, served at `/uploads/celebration-templates/:filename`) and `/api/v1/calendar/wish-templates`. Integrated into both the Dashboard mini-calendar (`dashboard/src/pages/dashboard/Dashboard.tsx`) and `/calendar` (`dashboard/src/pages/calendar/Calendar.tsx`) alongside approved employee leaves, team celebrations, and optional CRM meetings/tasks.
- **Soft Deletes**: Core CRM/finance/HR-document entities (`Company`, `Contact`, `Customer`, `Lead`, `Deal`, `Document`, `Proposal`, `FinancialTransaction`, `Invoice`, `OfferLetter`, `SalarySlip`) use `deletedAt DateTime?` and queries filter `deletedAt: null`. `User` also keeps a `deletedAt DateTime?` column for legacy filtering, while `deleteUser()` (`backend/src/modules/users/user.service.ts`) performs a hard delete (cascading HR tables and reassigning required CRM foreign keys to the deleting admin).
- **Audit Logging**: `logAudit(...)` in `backend/src/modules/audit/audit.service.ts` appends `AuditLog` rows using actor/IP from `request-context.ts`.

## 6. Authentication & Authorization Approach

- **Authentication**: `POST /api/v1/auth/login` verifies `bcryptjs` hash (and Cloudflare Turnstile token via `https://challenges.cloudflare.com/turnstile/v0/siteverify` when `SecuritySetting.captchaEnabled` is true) and either issues a 7-hour JWT (`{ sub: String(user.id) }`) signed with `JWT_SECRET` or initiates an `MFA_LOGIN` Email OTP challenge (`EMAIL_OTP` via SMTP) completed at `POST /api/v1/auth/mfa/verify`. `authenticateToken` (`backend/src/modules/auth/auth.middleware.ts`) verifies the `Bearer` token, loads live user/role/permissions via `getUserProfile(userId)`, attaches `req.user`, and sets `actorId` in request context.
- **Authorization (RBAC)**: Roles (`ADMIN`, `SALES_MANAGER`, `SALES_EMPLOYEE`, `REPORT_VIEWER`) map to `Permission` codes via `RolePermission`.
  - Backend uses `requirePermission(code)` / `requireAnyPermission(...codes)` in `backend/src/modules/permission/permission.middleware.ts`.
  - Several newer modules (`attendance`, `calendar`, `documents`, `employee-documents`, `expenses`, `invoices`, `leaves`, `proposals`, `offer-letters`, `salary-slips`, `tasks`) also run idempotent `ensure*Permissions()` helpers on router load. For HRMS/workspace modules (`attendance`, `calendar`, `leaves`, `employee-documents`, `salary-slips`, `tasks`) using `syncModulePermissions()` (`backend/src/modules/permission/permission.service.ts`), `ADMIN` is always kept in sync while non-`ADMIN` default grants run only when a permission code is newly created so UI permission edits/revocations persist across restarts.
  - Frontend uses `hasPermission(permission, adminOnly)` in `ProtectedRoute.tsx` (`ADMIN` bypasses non-admin checks on frontend; backend enforces DB-backed permissions).

## 7. Critical Implementation Patterns & Invariants

- **Module structure**: `*.validation.ts` (Zod), `*.service.ts` (Prisma + `AppError` subclass + `logAudit`), `*.controller.ts`, `*.routes.ts`.
- **Zod v4 schema composition**: `.partial()`/`.extend()` cannot be called on object schemas that already contain `.refine()`/`.superRefine()`. Define an unrefined base object, then derive the refined create schema and partial update schema from that base. Verified in `backend/src/modules/invoices/invoice.validation.ts`.
- **Error handling**: Throw subclasses of `AppError` (or handle `ZodError` + module error in controller) so `errorMiddleware` returns structured HTTP status codes rather than `500 Internal server error`.
- **API wrapper behavior**: `dashboard/src/lib/api.ts` prefixes `VITE_API_URL` (auto-appending `/api/v1` if bare origin), maps `>= 500` errors to a generic user-facing message, and **automatically unwraps `payload.data`** whenever `"data"` is a top-level key in the JSON response (so `request<T>()` returns the unwrapped `data` directly, and paginated list controllers should wrap `{ success: true, data: { data/items, pagination } }` rather than putting `data` and `pagination` as siblings).
- **ESM import style in backend TS**: Relative imports inside `backend/src/` use `.js` extensions (e.g., `from './offer-letter.service.js'`).
- **Local uploads path**: Static `/uploads` is served from `process.cwd()/uploads` locally or `/tmp/uploads` when `process.env.VERCEL` is truthy (`backend/src/app.ts`).

## 8. Known Technical Constraints & Limitations

- **No automated test suite**: `backend/package.json` `test` script is a stub; `dashboard/package.json` has no test runner. Verification relies on TypeScript compilation (`tsc`, `tsc -b`), Vite build (`vite build`), `oxlint`, Prisma CLI checks, and manual/scripted checks.
- **No refresh tokens**: JWT access tokens expire after `7h`; users must log in again.
- **Serverless vs long-running server**: `initReminderScheduler()` and `initSocketServer()` run in `backend/src/server.ts`, which does **not** run inside Vercel serverless invocations (`backend/api/index.js` imports `app.js` directly). On serverless deployments, `emitToUser`/`emitToUsers` safely no-op and `Messages.tsx` / `NotificationContext.tsx` fall back to REST polling when Socket.IO is disconnected. Similarly, local disk `/uploads` on Vercel uses `/tmp`, which is ephemeral.
- **Neon pooled connection & `prisma migrate dev`**: Running `prisma migrate dev` against a Neon `-pooler` connection can hang on shadow DB/advisory locks. Generating migration SQL via `prisma migrate diff` and applying with `prisma migrate deploy` works reliably.
- **Signature storage on Offer Letters & Salary Slips**: `OfferLetter.signatureDataUrl` and `SalarySlip.signatureDataUrl` store uploaded signature images as base64 data URLs (`Text` column, capped at 2 MB on frontend, 15 MB Express JSON limit).
- **Incomplete/placeholder areas**: `PayrollRecord` (`hr_payroll_records`) exists in `schema.prisma` as a legacy/unused table alongside the implemented `SalarySlip` (`salary_slips`) module. `Company` has a schema model and frontend types/columns, while no standalone `companies` module is mounted in `backend/src/app.ts`.
