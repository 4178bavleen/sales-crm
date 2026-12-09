# Sales CRM & HRMS — Developer Manual

> Single-source onboarding and maintenance guide for the **Sales CRM & HRMS** web application
> (`Vibrantick Infotech Solutions`). Intended for a developer picking up the repository.
>
> **Scope of verification:** Written against the actual source in `backend/` and `dashboard/`
> (paths, routes, scripts, schema models, and conventions). When this document and the code
> disagree, **the code wins** — verify before changing anything.
>
> **Last reviewed:** 2026-12-09

---

## Table of Contents

1. [What this project is](#1-what-this-project-is)
2. [Technology stack](#2-technology-stack)
3. [Repository layout](#3-repository-layout)
4. [Prerequisites](#4-prerequisites)
5. [Local setup](#5-local-setup)
6. [Environment variables](#6-environment-variables)
7. [Running the applications](#7-running-the-applications)
8. [Database (Prisma)](#8-database-prisma)
9. [Architecture overview](#9-architecture-overview)
10. [Backend architecture](#10-backend-architecture)
11. [API surface](#11-api-surface)
12. [Authentication & authorization](#12-authentication--authorization)
13. [Frontend architecture](#13-frontend-architecture)
14. [Business flows](#14-business-flows)
15. [Coding conventions & invariants](#15-coding-conventions--invariants)
16. [Build, lint & verification](#16-build-lint--verification)
17. [Deployment](#17-deployment)
18. [Known limitations & gotchas](#18-known-limitations--gotchas)
19. [Troubleshooting](#19-troubleshooting)
20. [Onboarding checklist](#20-onboarding-checklist)
21. [Key file map](#21-key-file-map)

---

## 1. What this project is

A two-package web application for managing the full sales lifecycle and HR operations:

- **Sales CRM**: leads, follow-ups, contacts, companies/customers, deals pipeline, products &
  services, proposals, targets, reports, documents.
- **Finance**: invoices, payments, expenses, financial transactions.
- **HRMS**: employees, attendance, leave requests & policies, offer letters, salary slips.
- **Administration**: users, roles & permissions (RBAC), audit logs, notifications, integration
  settings (email/SMTP, WhatsApp, Facebook Lead Ads).

There are **no desktop or mobile clients** in this repository — only the web dashboard and its
REST API.

---

## 2. Technology stack

### Backend (`backend/`)

| Concern | Choice |
|---|---|
| Runtime | Node.js **22.x** |
| Language | TypeScript (`^7.0.2`), CommonJS output, `nodenext` resolution (`.js` import specifiers) |
| Web framework | **Express 5** (`helmet`, `cors`, `cookie-parser`) |
| ORM / DB | **Prisma 7** (`@prisma/client`, `@prisma/adapter-pg`, `pg`) on **PostgreSQL** (Neon) |
| Auth | `jsonwebtoken` (7-hour access token), `bcryptjs` |
| Validation | `zod` v4 |
| Files / docs | `multer` (uploads), `pdfkit` (PDF), `xlsx` (spreadsheet import/export) |
| Email | `nodemailer` (SMTP, configured via DB settings) |

### Frontend (`dashboard/`)

| Concern | Choice |
|---|---|
| Framework | **React 19** + **React Router 7** (`BrowserRouter`) |
| Build tool | **Vite 8** |
| Language | TypeScript |
| Styling | **Tailwind CSS v4** (`@tailwindcss/vite`), `lucide-react` icons |
| Data / forms | `@tanstack/react-query`, native `fetch` wrapper, `react-hook-form`, `zod`, `recharts`, `xlsx` |
| Lint | `oxlint` |

> **No automated test suite exists.** `backend`'s `npm test` is a stub that exits 1, and the
> dashboard has no test runner. Verification relies on TypeScript compilation, Vite build,
> `oxlint`, Prisma CLI checks, and manual testing.

---

## 3. Repository layout

```
sales-crm/
├─ AGENTS.md                 # AI/agent + contributor rules (read first)
├─ .ai/                      # Project knowledge base (MEMORY, ARCHITECTURE, DECISIONS, tasks)
├─ docs/                     # Project flow + this developer manual
├─ backend/                  # Node/Express REST API
│  ├─ src/
│  │  ├─ app.ts              # Express app, middleware, route mounting
│  │  ├─ server.ts           # Long-running server bootstrap
│  │  ├─ config/             # env validation, Prisma client
│  │  ├─ common/             # context, errors, middleware, reminder scheduler
│  │  └─ modules/<feature>/  # validation / service / controller / routes
│  ├─ prisma/                # schema.prisma, migrations/, seed/
│  ├─ api/index.js           # Vercel serverless entry (wraps dist/app.js)
│  ├─ prisma.config.ts       # Prisma 7 config (adapter-pg)
│  └─ vercel.json
└─ dashboard/                # React/Vite SPA
   ├─ src/
   │  ├─ App.tsx             # Routes + guards
   │  ├─ main.tsx            # BrowserRouter mount
   │  ├─ components/         # layout, auth guards, shared UI
   │  ├─ context/            # NotificationContext
   │  ├─ lib/                # api.ts, endpoints.ts, auth.ts, search.ts
   │  ├─ pages/<module>/     # feature screens
   │  └─ types/
   ├─ vite.config.ts         # dev server port 5555
   └─ vercel.json            # SPA rewrite
```

---

## 4. Prerequisites

- **Node.js 22.x** (backend pins `engines.node = 22.x`)
- **npm**
- A **PostgreSQL** database. The project targets **Neon**; any PostgreSQL 14+ instance works.
- Git

---

## 5. Local setup

### 5.1 Clone and install

```bash
git clone <repository-url>
cd sales-crm

# Backend
cd backend
npm install

# Dashboard (separate terminal or after backend install)
cd ../dashboard
npm install
```

### 5.2 Configure environment files

Create `backend/.env` and `dashboard/.env` (see [Section 6](#6-environment-variables)). Do **not**
commit real secrets — `.env` files are git-ignored.

### 5.3 Prepare the database

```bash
cd backend
npm run db:validate     # validate schema.prisma
npm run db:generate     # generate Prisma client
npm run db:deploy       # apply committed migrations
npm run db:seed         # seed roles, permissions, admin, lead sources, pipeline stages, targets
```

> The admin account is created from `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in
> `backend/.env`. Re-running the seed will **not** modify an existing user with that email.

### 5.4 Start both apps

```bash
# Terminal 1 — backend (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — dashboard (http://localhost:5555)
cd dashboard
npm run dev
```

Log in with the admin credentials you configured in `backend/.env`.

---

## 6. Environment variables

### Backend — `backend/.env`

Validated at startup by `backend/src/config/env.ts` (Zod). The process throws if required values
are missing/invalid.

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `development` \| `production` \| `test` (default `development`) |
| `PORT` | yes | API port (default `5000`) |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `FRONTEND_URL` | yes | Dashboard origin used by CORS (e.g. `http://localhost:5555`) |
| `JWT_SECRET` | yes | Secret used to sign 7h access tokens |
| `SHADOW_DATABASE_URL` | optional | Used by Prisma for migration shadow DB |
| `ADMIN_NAME` | seed only | Admin display name |
| `ADMIN_EMAIL` | seed only | Admin login email |
| `ADMIN_PASSWORD` | seed only | Admin password (bcrypt-hashed, ≤ 72 bytes) |

```dotenv
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require
FRONTEND_URL=http://localhost:5555
JWT_SECRET=replace-with-a-long-random-secret

# Used only by `npm run db:seed`
ADMIN_NAME=Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=change-me
```

### Dashboard — `dashboard/.env`

| Variable | Required | Notes |
|---|---|---|
| `VITE_API_URL` | yes | API base. A bare origin auto-appends `/api/v1`; can also pass full `/api/v1` path. |

```dotenv
VITE_API_URL=http://localhost:5000/api/v1
```

> `dashboard/src/lib/endpoints.ts` throws at module load if `VITE_API_URL` is missing, and appends
> `/api/v1` automatically when given a bare origin.

---

## 7. Running the applications

| App | Command | URL |
|---|---|---|
| Backend dev (watch) | `cd backend && npm run dev` | `http://localhost:5000` |
| Backend health | — | `GET /api/v1/health` |
| Dashboard dev | `cd dashboard && npm run dev` | `http://localhost:5555` |
| Dashboard preview (built) | `cd dashboard && npm run preview` | served by Vite |

CORS allows requests from `FRONTEND_URL` plus any `http://localhost:*` / `http://127.0.0.1:*`
origin (for local dev on any port).

---

## 8. Database (Prisma)

- Schema: `backend/prisma/schema.prisma`
- Config: `backend/prisma.config.ts` (Prisma 7 + `@prisma/adapter-pg`)
- Generated client output: `backend/src/generated/prisma`
- Migrations: `backend/prisma/migrations/`
- Seeds: `backend/prisma/seed/`

### 8.1 Common commands

```bash
cd backend
npm run db:validate   # prisma validate
npm run db:generate   # prisma generate  (also runs in prebuild)
npm run db:deploy     # prisma migrate deploy  (apply committed migrations)
npm run db:status     # prisma migrate status
npm run db:format     # prisma format
npm run db:seed       # tsx prisma/seed/index.ts
npm run db:migrate    # prisma migrate dev  (see warning below)
npm run db:reset      # prisma migrate reset  (DESTRUCTIVE)
```

> ⚠️ **Neon pooled connections:** running `prisma migrate dev` against a `-pooler` URL can hang on
> shadow-DB/advisory locks. Safer pattern: author the migration SQL (e.g. via `prisma migrate diff`)
> and apply it with `prisma migrate deploy`.

### 8.2 Data model domains

**Users, RBAC & HR**
`Role`, `Permission`, `RolePermission`, `Team`, `User`, `EmployeePhone`, `HrDepartment`,
`HrDesignation`, `EmployeeProfile`, `Attendance`, `LeaveTypePolicy`, `LeaveRequest`,
`PayrollRecord` (legacy, schema-only), `EmployeeDocument`.

**Offer Letters & Salary Slips**
`OfferLetter`, `OfferLetterClause`, `OfferLetterStatusHistory`,
`SalarySlip`, `SalarySlipItem`, `SalarySlipStatusHistory`.

**CRM master & entities**
`LeadSource`, `ProductService`, `Reason`, `PipelineStage`, `Company`, `Contact`, `Customer`,
`Lead`, `LeadAssignment`, `Deal`, `DealStageHistory`.

**Activity & documents**
`Task`, `TaskRescheduleHistory`, `Activity`, `Meeting`, `MeetingParticipant`,
`Document`, `DocumentVersion`.

**Targets & imports**
`RevenueTarget`, `TargetChange`, `ImportBatch`, `ImportRow`.

**Proposals, finance & invoicing**
`Proposal`, `ProposalItem`, `FinancialTransaction`, `Invoice`, `InvoiceItem`,
`InvoicePayment`, `InvoiceSetting`.

**System & integrations**
`Notification`, `AuditLog`, `EmailSetting`, `WhatsAppSetting`, `FacebookSetting`.

### 8.3 Modeling conventions

- **Employees are not a separate table.** An employee is a `User` (in `users`) paired 1-to-1 with
  `EmployeeProfile` (`employee_profiles`), plus `EmployeePhone`, department, designation, and HR
  records.
- **Soft deletes:** core CRM/finance/HR-document entities (`Company`, `Contact`, `Customer`, `Lead`,
  `Deal`, `Document`, `Proposal`, `FinancialTransaction`, `Invoice`, `OfferLetter`, `SalarySlip`)
  use `deletedAt DateTime?`; queries filter `deletedAt: null`.
  - Exception: `deleteUser()` hard-deletes the `User` (cascading HR tables and reassigning required
    CRM foreign keys to the deleting admin).
- **Audit logging:** service mutations call `logAudit(...)` (`backend/src/modules/audit/audit.service.ts`)
  which appends `AuditLog` rows using the actor/IP from request context.

---

## 9. Architecture overview

```mermaid
flowchart LR
    Browser["React 19 + Vite SPA<br/>dashboard/"]
    API["Express 5 REST API<br/>/api/v1 (backend/src/app.ts)"]
    Auth["JWT + RBAC middleware<br/>authenticateToken / requirePermission"]
    Modules["Domain modules<br/>backend/src/modules/*"]
    ORM["Prisma 7 client<br/>@prisma/adapter-pg"]
    DB[("PostgreSQL (Neon)")]
    Ext["SMTP, WhatsApp Cloud API,<br/>Facebook Graph"]
    Files["/uploads (local) or /tmp (Vercel)"]

    Browser -->|"HTTPS JSON + Bearer JWT"| API
    API --> Auth --> Modules
    Modules --> ORM --> DB
    Modules --> Ext
    Modules --> Files
```

**Deployment topology**

- `dashboard/vercel.json`: SPA rewrite `/(.*) -> /index.html`.
- `backend/vercel.json` + `backend/api/index.js`: serverless wrapper around `dist/app.js`
  (also runnable standalone via `node dist/server.js`).

---

## 10. Backend architecture

### 10.1 Bootstrap

- `backend/src/server.ts` — connects Prisma, starts the reminder scheduler, listens on `env.PORT`.
  Used for long-running deployments.
- `backend/api/index.js` — Vercel serverless handler importing compiled `dist/app.js`.
  **Does not** start the reminder scheduler, and `/uploads` maps to ephemeral `/tmp`.

### 10.2 Middleware pipeline (`backend/src/app.ts`)

1. `requestContextMiddleware` — `AsyncLocalStorage` per-request context (`actorId`, IP).
2. `helmet()` with cross-origin resource policy.
3. Dynamic `cors(...)` for `FRONTEND_URL` + localhost/127.0.0.1.
4. Raw-body capture for `/api/v1/webhooks/facebook` (needed for signature verification).
5. `express.json({ limit: '15mb' })`, `express.urlencoded(...)`, `cookieParser()`.
6. Static `/uploads` serving (local cwd, or `/tmp` when `process.env.VERCEL` is set).
7. `requestLogger`.
8. Module routers under `/api/v1/*`.
9. `notFoundMiddleware` → `errorMiddleware`.

### 10.3 Module pattern

Each feature lives in `backend/src/modules/<feature>/` with four layers:

| File | Responsibility |
|---|---|
| `*.validation.ts` | Zod v4 request schemas |
| `*.service.ts` | Prisma queries/transactions, business rules, `logAudit(...)`, notifications/emails |
| `*.controller.ts` | Parse input, read `req.user`, map `ZodError`/`AppError` to HTTP responses |
| `*.routes.ts` | Mount `authenticateToken`, `requirePermission`/`requireAnyPermission`, optional `multer`, controllers |

Several newer modules (`attendance`, `documents`, `expenses`, `invoices`, `leaves`, `proposals`,
`offer-letters`, `salary-slips`) run idempotent `ensure*Permissions()` helpers on router load.

### 10.4 Response envelope

**Success**
```json
{ "success": true, "message": "optional", "data": { } }
```

**Failure** (from `errorMiddleware`)
```json
{ "success": false, "error": { "message": "..." } }
```

- Throw subclasses of `AppError` (or handle `ZodError` in the controller) so the middleware returns
  correct status codes instead of a generic `500`.
- Errors ≥ 500 are logged to console and appended to `backend/logs/crm_last_error.log`.
- Payloads over 15 MB return `413`; malformed JSON returns `400`.

> **Pagination convention:** for list endpoints, wrap the payload so the frontend's automatic
> `data` unwrapping works:
> `{ success: true, data: { data: [...], pagination: {...} } }` (not siblings of `data`).

### 10.5 Request context & audit

- `backend/src/common/context/request-context.ts` stores `actorId` and client IP via
  `AsyncLocalStorage`.
- `logAudit(...)` reads that context so services don't need to thread actor/IP through every call.

---

## 11. API surface

All routes are mounted under **`/api/v1`** in `backend/src/app.ts`. The dashboard's path constants
live in **`dashboard/src/lib/endpoints.ts`** (single source of truth). Keep both in sync.

Health:
- `GET /` → `{ success: true, message: "Sales CRM API is running" }`
- `GET /api/v1/health` → same shape

| Base path | Module | Purpose |
|---|---|---|
| `/auth` | auth | login, me, logout |
| `/users` | users + user-detail | user/employee management |
| `/permissions` | permission | roles & permissions |
| `/leads` | leads | leads, assignment, status, import |
| `/contacts` | contacts | contacts |
| `/customers` | customers | customers |
| `/deals` | deals | deals, stage moves, close |
| `/products-services` | products-services | catalog |
| `/proposals` | proposals | proposals + approval workflow |
| `/tasks` | tasks | tasks & follow-ups |
| `/activities` | activities | activity log |
| `/meetings` | meetings | meetings |
| `/targets` | targets | revenue targets |
| `/reports` | reports | reporting + export |
| `/documents` | documents | docs + versions + download |
| `/invoices` | invoices | invoices, payments, PDF, email, WhatsApp |
| `/expenses` | expenses | expenses |
| `/attendance` | attendance | attendance (incl. bulk) |
| `/leaves` | leaves | leave requests + policies |
| `/offer-letters` | offer-letters | offer letters |
| `/salary-slips` | salary-slips | salary slips |
| `/notifications` | notifications | in-app notifications |
| `/audit-logs` | audit | audit trail |
| `/settings/email` | email | SMTP settings + test |
| `/settings/whatsapp` | whatsapp | WhatsApp settings + test |
| `/settings/facebook` | facebook | Facebook settings + OAuth |
| `/webhooks/facebook` | facebook | lead-ads webhook (raw body) |

> There is **no standalone `companies` module mounted**, even though `Company` exists in the schema
> and is used across CRM entities.
>
> `docs/PROJECT_FLOW.md` is a useful older user/flow guide but some parts predate newer modules —
> verify against code.

---

## 12. Authentication & authorization

### 12.1 Login flow

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Dashboard
    participant API as Express /api/v1
    participant DB as PostgreSQL (Prisma)

    U->>FE: email + password
    FE->>API: POST /api/v1/auth/login
    API->>DB: lookup active User + Role + RolePermissions
    DB-->>API: user + passwordHash + permissions[]
    API-->>FE: 7h JWT + user profile
    FE->>FE: store session in localStorage ("salesflow.session")
    FE->>API: GET /api/v1/* (Authorization: Bearer <jwt>)
    API->>API: authenticateToken → getUserProfile(userId)
    API->>API: requirePermission(code)
    API->>DB: transactional read/write + AuditLog
    API-->>FE: { success: true, data }
```

- Password verification uses `bcryptjs`.
- JWT payload is `{ sub: String(user.id) }`, expiry **7h**, signed with `JWT_SECRET`.
- `GET /auth/me` returns the live user (permissions re-read from DB each request), so role/permission
  changes take effect without re-login.
- Login/logout/failed-login are audited.
- **No refresh tokens** — the user must log in again after 7h.

### 12.2 RBAC

Roles (seeded in `backend/prisma/seed/permission.seed.ts`):

| Role | Intent |
|---|---|
| `ADMIN` | Full access (all permission codes) |
| `SALES_MANAGER` | Sales team management |
| `SALES_EMPLOYEE` | Sales operations |
| `REPORT_VIEWER` | Read-only reporting access |

Authorization is enforced with:
- Backend: `requirePermission(code)` / `requireAnyPermission(...codes)` in
  `backend/src/modules/permission/permission.middleware.ts`.
- Frontend: `hasPermission(permission, adminOnly)` in
  `dashboard/src/components/auth/ProtectedRoute.tsx`. `ADMIN` bypasses non-`adminOnly` checks on
  the UI; the backend still enforces DB-backed permissions.

**Permission codes** (from the seed; modules may add more via `ensure*Permissions()`):

```
users.view | users.create | users.edit | users.delete
permissions.view | permissions.manage | roles.view | roles.manage
leads.view | leads.create | leads.edit | leads.delete | leads.import | leads.export
deals.view | deals.create | deals.edit | deals.delete | deals.move
contacts.view | contacts.create | contacts.edit | contacts.delete
tasks.view | tasks.create | tasks.edit | tasks.delete
activities.view | activities.create
targets.view | targets.create | targets.edit | targets.delete
meetings.view | meetings.create | meetings.edit | meetings.delete
reports.view | reports.export
products_services.view | products_services.create | products_services.edit | products_services.delete
proposals.view | proposals.create | proposals.edit | proposals.delete | proposals.approve | proposals.send
attendance.view | attendance.viewAll | attendance.create | attendance.edit | attendance.delete | attendance.manage
offer_letters.view | offer_letters.create | offer_letters.edit | offer_letters.delete | offer_letters.issue
salary_slips.view | salary_slips.create | salary_slips.edit | salary_slips.delete | salary_slips.issue
```

> Adding/changing an endpoint requires updating all of: `backend/src/app.ts`,
> `backend/prisma/seed/permission.seed.ts` (and any module `ensure*Permissions()`),
> `dashboard/src/lib/endpoints.ts`, `dashboard/src/components/layout/Sidebar.tsx`, and
> `dashboard/src/App.tsx`.

---

## 13. Frontend architecture

- **Entry & routing:** `main.tsx` mounts `<BrowserRouter>` → `App.tsx`. Only `/login` is public; all
  other routes are wrapped in `<RequireAuth>` → `<NotificationProvider>` → `<AppShell>`
  (`Sidebar` + `Topbar` + main content).
- **Route protection:** `ProtectedRoute` checks `hasPermission(permission, adminOnly)` against
  `session.user.permissions`. Some routes accept an array of permissions (any-of).
- **Session state:** `dashboard/src/lib/auth.ts` persists the session to `localStorage` under
  `salesflow.session` and notifies subscribers (consumed by `useSyncExternalStore` in
  `lib/useSession.ts`). `refreshSession()` re-reads `/auth/me` on load and clears on `401`.
- **HTTP:** all calls go through `request<T>()` in `dashboard/src/lib/api.ts`, using path builders
  from `lib/endpoints.ts`. The wrapper:
  - prefixes `VITE_API_URL` (auto-appending `/api/v1` for bare origins),
  - throws `ApiError` on non-2xx (with `status`),
  - maps `>= 500` to a generic user-facing message,
  - **automatically unwraps `payload.data`** when the response has a top-level `data` key.
- **Notifications:** `context/NotificationContext.tsx` polls/manages in-app notifications.
- **Search:** `lib/search.ts` implements global search (`SYSTEM_PAGES` + cross-module queries).

### Route map (from `dashboard/src/App.tsx`)

| Path | Permission |
|---|---|
| `/login` | public |
| `/` | authenticated |
| `/leads` | `leads.view` |
| `/contacts` | `contacts.view` |
| `/customers` | any of `deals.view`, `contacts.view`, `leads.view` |
| `/proposals`, `/customer-proposals` | `proposals.view` |
| `/deals` | `deals.view` |
| `/products-services` (+ legacy aliases) | `products_services.view` |
| `/follow-ups` | any of `leads.view`, `tasks.view` |
| `/daily-calls` | any of `tasks.view`, `leads.view` |
| `/tasks` | `tasks.view` |
| `/meetings` | `meetings.view` |
| `/targets` | `targets.view` |
| `/reports` | `reports.view` |
| `/calendar` | any of `tasks.view`, `meetings.view` |
| `/profile` | authenticated |
| `/notifications` | authenticated |
| `/audit-logs` | admin only |
| `/documents` | `documents.view` |
| `/employees`, `/users` (+ aliases) | `users.view` |
| `/employees/new`, `/users/new` | admin only |
| `/employees/:id`, `/users/:id` | authenticated (details) |
| `/attendance` (+ aliases) | `attendance.view` |
| `/leaves`, `/my-leaves` (+ aliases) | `leave.view` |
| `/offer-letters` (+ aliases) | `offer_letters.view` |
| `/offer-letters/new` | `offer_letters.create` |
| `/offer-letters/:id/edit` | `offer_letters.edit` |
| `/salary-slips` (+ aliases) | `salary_slips.view` |
| `/salary-slips/new` | `salary_slips.create` |
| `/salary-slips/:id/edit` | `salary_slips.edit` |
| `/permissions`, `/roles-permissions` | any of `roles.view`, `permissions.view` |
| `/settings` | admin only |
| `/expenses` (+ aliases) | `expenses.view` |
| `/invoices`, `/invoice` | `invoices.view` |
| `/invoices/new` | any of `invoices.create`, `invoices.edit` |
| `/invoices/settings` | admin only + `invoices.settings` |
| `/invoices/:id` | `invoices.view` |
| `/invoices/:id/edit` | `invoices.edit` |
| `/settings/facebook/callback` | admin only |

---

## 14. Business flows

### 14.1 Sales pipeline

```
Lead (manual | Excel/Sheets ImportBatch | Facebook webhook)
  └─ LeadAssignment
      └─ qualify & convert → Customer + Contact + Company
          └─ Deal across PipelineStage (DealStageHistory)
              └─ Proposal (approval workflow)
                  └─ Deal WON
                      └─ Invoice / InvoicePayment
                          └─ FinancialTransaction (cashflow sync) + RevenueTarget attainment
```

### 14.2 HRMS / offer letters / salary slips

```
User + EmployeeProfile
  ├─ Attendance
  ├─ LeaveRequest (validated against LeaveTypePolicy; optional document upload)
  ├─ OfferLetter (OfferLetterClause[] + OfferLetterStatusHistory[])
  └─ SalarySlip (SalarySlipItem[] + SalarySlipStatusHistory[];
                  attendance summary from Attendance + unpaid LeaveRequest)
```

### 14.3 Cross-cutting concerns

- Every mutation writes an `AuditLog` via `logAudit(...)`.
- In-app notifications via `createInAppNotification(...)`.
- On long-running server deployments, `reminder-scheduler.service.ts` scans due/overdue tasks,
  upcoming meetings, follow-ups, and target milestones.

### 14.4 External integrations

| Integration | Where | Notes |
|---|---|---|
| SMTP email | `backend/src/modules/email/` | `nodemailer`, configured via `EmailSetting` |
| WhatsApp Cloud API | `backend/src/modules/whatsapp/` | configured via `WhatsAppSetting` |
| Facebook Lead Ads | `backend/src/modules/facebook/` | webhook `/api/v1/webhooks/facebook` (raw-body verification) + OAuth; `FacebookSetting` |
| PDF | `backend/src/modules/invoices/` | `pdfkit`; frontend uses `window.print()` for offer letters / salary slips |
| Spreadsheets | backend + frontend | `xlsx` for import/export |

---

## 15. Coding conventions & invariants

- **Verify against code first** — don't rely on docs alone.
- **Preserve working behavior** — don't refactor unrelated modules or change response envelopes.
- **No business data in `localStorage`.** Only the auth session (`salesflow.session`) and UI
  preferences (e.g., sidebar collapse) belong there. All business records persist in PostgreSQL via
  Prisma/Express.
- **Module structure** — follow `validation → service → controller → routes`.
- **Errors** — throw `AppError` subclasses; map `ZodError` in controllers.
- **ESM-style imports in backend TS** — relative imports use `.js` extensions
  (e.g., `from './offer-letter.service.js'`).
- **Soft-delete filters** — always filter `deletedAt: null` where applicable.
- **Route/permission parity** — keep app router, permission seed, frontend endpoints, sidebar, and
  `App.tsx` aligned.
- **No comments unless requested** per repo AI conventions (see `AGENTS.md`).
- **Never commit secrets** (`.env`, DB URLs, JWT secrets, API tokens).

---

## 16. Build, lint & verification

```bash
# Backend
cd backend
npm run build          # prebuild: prisma generate → tsc
npm run db:validate    # after schema edits
npm run db:generate    # after schema edits

# Dashboard
cd dashboard
npm run build          # tsc -b && vite build
npm run lint           # oxlint
```

- **Schema changes:** `npx prisma validate && npx prisma generate`, then create/verify a migration
  before applying.
- **No automated tests:** treat TypeScript builds, lint, Prisma checks, and manual testing as the
  verification gate. Do not claim a build/test passed unless you actually ran it.

Recommended pre-handoff check:
```bash
cd backend && npm run db:validate; if ($?) { npm run build }
cd ../dashboard; if ($?) { npm run lint; if ($?) { npm run build } }
```

---

## 17. Deployment

### 17.1 Frontend (Vercel)

- Root directory: `dashboard`
- Build: `npm run build` → output `dist`
- `vercel.json` rewrites all routes to `/index.html` (SPA).
- Set `VITE_API_URL` in the Vercel project environment.

### 17.2 Backend (Vercel serverless)

- Root directory: `backend`
- `vercel.json`: `installCommand: npm install --include=dev`, `buildCommand: npm run build`,
  bundles `dist/**` and `assets/**` into `api/index.js`, rewrites `/(.*) -> /api`.
- `api/index.js` imports `dist/app.js` (the app) — **not** `server.ts`.
- Set `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, `NODE_ENV=production`, etc.

### 17.3 Backend (long-running, optional)

```bash
cd backend
npm run build
npm run start        # node dist/server.js
```

This mode runs `initReminderScheduler()` and serves `/uploads` from disk (persistent only if the
host provides persistent storage).

---

## 18. Known limitations & gotchas

- **No automated test suite** (see above).
- **No refresh tokens** — 7h JWT; re-login required after expiry.
- **Serverless vs server:** reminder scheduler does not run on Vercel; `/uploads` on Vercel is
  ephemeral `/tmp`.
- **Neon + `migrate dev`:** can hang on pooled connections — prefer generate-SQL + `migrate deploy`.
- **Signature storage:** `OfferLetter.signatureDataUrl` and `SalarySlip.signatureDataUrl` store
  base64 data URLs (frontend caps at ~2 MB; API JSON limit is 15 MB).
- **Legacy/unused:** `PayrollRecord` (`hr_payroll_records`) exists in schema alongside the
  implemented `SalarySlip` module.
- **Companies:** `Company` model + frontend types exist, but no standalone `companies` router is
  mounted.
- **Auth error labeling:** failed logins throw `AuthError`; the frontend maps `401/403/>=500` to a
  neutral "Incorrect email or password" message.
- **`dashboard/README.md`** is the default Vite template — not project documentation.

---

## 19. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `VITE_API_URL is not set` | Add it to `dashboard/.env` |
| API calls fail with CORS | Set `FRONTEND_URL` correctly in `backend/.env`; localhost any-port is allowed |
| `Invalid environment variables` on backend start | One of the required env vars is missing/invalid (`env.ts` Zod parse) |
| `401` immediately after login | Token expired (7h) or user deactivated; sign in again |
| DB connection errors | Verify `DATABASE_URL`, SSL (`sslmode=require`), and network access to Neon |
| Prisma client out of date | Run `npm run db:generate` (build also does this) |
| Migration hangs | You're on a pooled Neon URL; use `migrate diff` + `migrate deploy` |
| Uploads not found on Vercel | `/uploads` is ephemeral `/tmp`; use object storage for persistence |
| Server error details needed | Inspect `backend/logs/crm_last_error.log` |

---

## 20. Onboarding checklist

- [ ] Install Node 22.x + npm, clone the repo.
- [ ] `cd backend && npm install`, `cd dashboard && npm install`.
- [ ] Create `backend/.env` (DB, JWT, frontend URL, admin seed vars).
- [ ] Create `dashboard/.env` with `VITE_API_URL`.
- [ ] `cd backend` → `npm run db:validate && npm run db:generate && npm run db:deploy && npm run db:seed`.
- [ ] `npm run dev` in `backend` and `dashboard`; log in as admin.
- [ ] Read `AGENTS.md`, `.ai/MEMORY.md`, `.ai/ARCHITECTURE.md`, `.ai/WORKFLOW.md`.
- [ ] Skim `backend/src/app.ts`, `backend/prisma/schema.prisma`, `dashboard/src/App.tsx`,
      `dashboard/src/lib/endpoints.ts`, `dashboard/src/lib/api.ts`.
- [ ] Run `npm run build` (both) and `npm run lint` (dashboard) to confirm a clean baseline.

---

## 21. Key file map

| File | Why it matters |
|---|---|
| `AGENTS.md` | Contributor/AI rules and startup checklist |
| `.ai/MEMORY.md` | Verified stack, paths, invariants |
| `.ai/ARCHITECTURE.md` | System design and data flows |
| `.ai/DECISIONS.md` | Architecture decision records |
| `.ai/WORKFLOW.md` | 12-step development lifecycle |
| `backend/src/app.ts` | Express setup + route mounting |
| `backend/src/server.ts` | Long-running bootstrap + scheduler |
| `backend/src/config/env.ts` | Required env vars (Zod) |
| `backend/src/config/database.ts` | Shared Prisma client (`@prisma/adapter-pg`) |
| `backend/src/common/` | Context, errors, middleware, reminder scheduler |
| `backend/src/modules/<feature>/` | Feature module layers |
| `backend/prisma/schema.prisma` | Full data model |
| `backend/prisma/seed/permission.seed.ts` | Roles + permission codes |
| `backend/prisma/seed/admin.seed.ts` | Admin account creation |
| `backend/api/index.js` | Vercel serverless entry |
| `dashboard/src/App.tsx` | Routes + guards |
| `dashboard/src/components/auth/ProtectedRoute.tsx` | `hasPermission` + guard |
| `dashboard/src/components/layout/Sidebar.tsx` | Permission-filtered navigation |
| `dashboard/src/lib/endpoints.ts` | API path source of truth |
| `dashboard/src/lib/api.ts` | Fetch wrapper + `ApiError` + data unwrap |
| `dashboard/src/lib/auth.ts` | Session storage (`salesflow.session`) + sign-in/out |
| `dashboard/src/lib/search.ts` | Global search |
| `docs/PROJECT_FLOW.md` | Older user/developer flow guide (verify against code) |

---

*Hand this file to the incoming developer along with repository access and the environment secrets
shared out-of-band (never commit them).*
