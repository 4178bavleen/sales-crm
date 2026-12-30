# System Architecture — Sales CRM & HRMS

> Verified against `backend/` and `dashboard/`. Keep diagrams and component boundaries aligned with actual code.

## 1. High-Level Topology

This repository is a two-package web application (no desktop or mobile clients):

- **`dashboard/`**: React 19 + TypeScript + Vite SPA styled with Tailwind CSS v4.
- **`backend/`**: Node.js 22 + Express 5 + TypeScript REST API (`dist/` compiled output) using Prisma 7 (`@prisma/adapter-pg`) connected to PostgreSQL (Neon).
- **Deployment Targets**:
  - `dashboard/vercel.json`: SPA rewrite (`/(.*) -> /index.html`).
  - `backend/vercel.json` + `backend/api/index.js`: Serverless wrapper around `dist/app.js` (also supports standalone `node dist/server.js`).

```mermaid
flowchart LR
    Browser["User Browser<br/>React 19 + Vite SPA (dashboard/)"]
    API["Express 5 REST API<br/>/api/v1 (backend/src/app.ts)"]
    Auth["JWT + RBAC Middleware<br/>authenticateToken / requirePermission"]
    Modules["Domain Modules<br/>backend/src/modules/*"]
    ORM["Prisma 7 Client<br/>@prisma/adapter-pg"]
    DB[("PostgreSQL (Neon)")]
    Ext["External Services<br/>SMTP (Nodemailer), WhatsApp Cloud API, Facebook Graph"]
    Files["Local / Ephemeral Storage<br/>/uploads & /tmp/uploads"]

    Browser -->|"HTTPS JSON + Bearer JWT"| API
    API --> Auth --> Modules
    Modules --> ORM --> DB
    Modules --> Ext
    Modules --> Files
```

## 2. Frontend Architecture (`dashboard/src/`)

- **Entry & Routing**: `main.tsx` mounts `<BrowserRouter>` -> `App.tsx`. Unauthenticated routes are limited to `/login`; all workspace routes sit inside `<RequireAuth>` -> `<NotificationProvider>` -> `<AppShell>` (`Sidebar` + `Topbar` + `<main>`).
- **Route Protection**: `ProtectedRoute.tsx` checks `hasPermission(permission, adminOnly)` against `session.user.permissions` (with `ADMIN` role bypassing non-`adminOnly` permission checks on UI).
- **State & Networking**:
  - Session state lives in `lib/auth.ts` (`localStorage` key `salesflow.session`, subscribed via `useSyncExternalStore` in `lib/useSession.ts`).
  - HTTP calls go through `request<T>()` in `lib/api.ts` using path builders in `lib/endpoints.ts` and `VITE_API_URL`; real-time messaging uses `socket.io-client` in `lib/socket.ts` (falling back to polling only when disconnected).
  - In-app notifications are managed via `context/NotificationContext.tsx`.
  - Page UIs reside under `dashboard/src/pages/<module>/`, shared UI/layout under `components/`, and domain helpers/types under `lib/` and `types/`.

## 3. Backend Architecture (`backend/src/`)

- **Bootstrap**:
  - `server.ts`: Connects Prisma, starts `initReminderScheduler()`, wraps Express in `http.createServer(app)`, initializes Socket.IO (`realtime/socket.ts`), and listens on `env.PORT`.
  - `api/index.js`: Vercel serverless handler importing `dist/app.js` (note: does not start `reminder-scheduler.service.ts` or Socket.IO).
- **Middleware Pipeline (`app.ts`)**:
  1. `requestContextMiddleware` (`AsyncLocalStorage` per-request context for `actorId` and IP)
  2. `helmet()`, dynamic `cors(...)` allowing `env.FRONTEND_URL` and `localhost`/`127.0.0.1`
  3. Raw body capture for `/api/v1/webhooks/facebook`
  4. `express.json({ limit: '15mb' })`, `express.urlencoded({ limit: '15mb' })`, `cookieParser()`
  5. Static `/uploads` route
  6. `requestLogger`
  7. Module routers mounted under `/api/v1/*`
  8. `notFoundMiddleware` -> `errorMiddleware`
- **Module Pattern (`backend/src/modules/<feature>/`)**:
  - `*.routes.ts`: Mounts `authenticateToken`, `requirePermission` / `requireAnyPermission`, optional `multer` upload middleware, and controllers; several modules invoke idempotent `ensure*Permissions()` on load.
  - `*.validation.ts`: Zod v4 schemas.
  - `*.controller.ts`: Parses input, extracts `req.user`, maps `ZodError` / `AppError` subclasses to HTTP responses.
  - `*.service.ts`: Executes Prisma queries/transactions, enforces business rules, writes `AuditLog`, and triggers notifications/emails when applicable.

## 4. Authentication & Authorization Flow

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Dashboard (React)
    participant API as Express /api/v1
    participant DB as PostgreSQL (Prisma)

    U->>FE: Submit email + password
    FE->>API: POST /api/v1/auth/login
    API->>DB: Lookup active User + Role + RolePermissions
    DB-->>API: User + passwordHash + permissions
    API-->>FE: 7h JWT + user profile + permissions[]
    FE->>FE: Save session in localStorage ("salesflow.session")
    FE->>API: GET /api/v1/* (Authorization: Bearer <jwt>)
    API->>API: authenticateToken (jwt.verify + getUserProfile)
    API->>API: requirePermission(code)
    API->>DB: Transactional read/write + AuditLog
    DB-->>API: Result
    API-->>FE: { success: true, data / ... }
```

## 5. Database Architecture (`backend/prisma/schema.prisma`)

Organized into logical domains in PostgreSQL:

- **Users, RBAC & HR**: `Role`, `Permission`, `RolePermission`, `Team`, `User`, `EmployeePhone`, `HrDepartment`, `HrDesignation`, `EmployeeProfile`, `Attendance`, `AttendanceLog`, `LeaveTypePolicy`, `LeaveRequest`, `PayrollRecord` (schema only), `EmployeeDocument`, `EmployeeDocumentRequirement`, `CalendarEvent`, `CelebrationTemplate`.
- **Offer Letters & Salary Slips**: `OfferLetter`, `OfferLetterClause`, `OfferLetterStatusHistory`, `SalarySlip`, `SalarySlipItem`, `SalarySlipStatusHistory`.
- **CRM Master & Entities**: `LeadSource`, `ProductService`, `Reason`, `PipelineStage`, `Company`, `Contact`, `Customer`, `Lead`, `LeadAssignment`, `Deal`, `DealStageHistory`.
- **Activity & Docs**: `Task`, `TaskRescheduleHistory`, `Activity`, `Meeting`, `MeetingParticipant`, `Document`, `DocumentVersion`.
- **Targets & Imports**: `RevenueTarget`, `TargetChange`, `ImportBatch`, `ImportRow`.
- **Proposals, Finance & Invoicing**: `Proposal`, `ProposalItem`, `FinancialTransaction`, `Invoice`, `InvoiceItem`, `InvoicePayment`, `InvoiceSetting`.
- **System, Messaging & Integration Settings**: `Conversation`, `ConversationParticipant`, `Message`, `Notification`, `AuditLog`, `EmailSetting`, `WhatsAppSetting`, `FacebookSetting`, `SecuritySetting`, `AuthChallenge`.

## 6. Module Relationships & Key Data Flows

- **Sales Pipeline Flow**: `Lead` (manual, Excel/Google Sheets `ImportBatch`, or Facebook webhook) -> `LeadAssignment` -> qualified & converted to `Customer` + `Contact` + `Company` -> `Deal` progresses across `PipelineStage` (`DealStageHistory`) -> `Proposal` -> `Deal` marked `WON` -> `Invoice` / `InvoicePayment` -> `FinancialTransaction` (cashflow sync) & `RevenueTarget` attainment.
- **HRMS, Calendar, Offer Letters & Salary Slips Flow**: `User` + `EmployeeProfile` (including base `salary`) -> `Attendance` + `AttendanceLog` (daily check-in/out, multi-session resume, break tracking, work mode `OFFICE`/`WFH`/`FIELD_VISIT`, optional GPS + IP capture, global Topbar live timer, and live team tracking), `LeaveRequest` (period-scoped validation against `LeaveTypePolicy`, automatic paid vs LWP split on quota exhaustion stored in `paidDays`/`lwpDays`/`lwpDates`, optional document upload), `CalendarEvent` (public/company/optional holidays & company events visible on Dashboard & `/calendar` for all employees, managed via `calendar.manage`), `EmployeeDocumentRequirement` (Admin-configured document list) + `EmployeeDocument` (PostgreSQL `fileData` binary storage with VPS `filePath` fallback and Admin/HR verification workflow), `OfferLetter` (with `OfferLetterClause[]` and `OfferLetterStatusHistory[]`), and `SalarySlip` / Payroll (with `SalarySlipItem[]`, `SalarySlipStatusHistory[]`, date-deduplicated LOP deduction from `Attendance` + LWP `LeaveRequest`, bulk monthly generation, Admin per-employee payroll breakdown modal, and employee `/my-payroll` live salary tracker).
- **Cross-Cutting Audit & Alerts**: Service mutations call `logAudit(...)` into `audit_logs` and `createInAppNotification(...)` into `notifications`. On long-running server processes (`server.ts`), `reminder-scheduler.service.ts` scans due/overdue tasks, upcoming meetings, follow-ups, and target milestones.

## 7. External Integrations

- **SMTP Email** (`backend/src/modules/email/`): `nodemailer` configured via DB `EmailSetting` (`email_settings`), used for notifications and invoice delivery.
- **WhatsApp Cloud API** (`backend/src/modules/whatsapp/`): Configured via `WhatsAppSetting` (`whatsapp_settings`) for alerts and invoice sharing.
- **Facebook Lead Ads** (`backend/src/modules/facebook/`): Webhook at `/api/v1/webhooks/facebook` (uses raw request body verification) + OAuth/page settings stored in `FacebookSetting` (`facebook_settings`).
- **PDF & Spreadsheet Processing**: `pdfkit` for backend PDF generation (e.g., invoices, offer letters); `xlsx` on backend & frontend for spreadsheet import/export; browser `window.print()` for Offer Letter and Salary Slip print/PDF rendering.
