# Technical Decision Register

> Record significant architectural and technical decisions here. Only document verified context, decisions, and consequences observed in the repository. Mark unknown historical details explicitly as unknown.

---

## DEC-001: Employees Modeled as `User` + `EmployeeProfile` (No Standalone `Employee` Table)

- **Date**: Unknown (established across `20261126140000_add_hrms_models` and `20261127100000_add_employee_profile_fields` migrations)
- **Context / Problem**: CRM users and HR employee records share identity, login access, roles, and reporting relationships.
- **Decision Made**: Store core identity/auth on `User` (`users`) and HR-specific fields 1-to-1 on `EmployeeProfile` (`employee_profiles`), alongside `EmployeePhone`, `HrDepartment`, `HrDesignation`, `Attendance`, `LeaveRequest`, and `EmployeeDocument` linked to `User.id`.
- **Reason**: Observed from `backend/prisma/schema.prisma` and `backend/src/modules/users/user-detail.service.ts` — avoids duplicating user accounts between CRM and HRMS. Historical rationale beyond code is not documented.
- **Alternatives Considered**: Unknown (standalone `Employee` table not present in `schema.prisma`).
- **Consequences**: Every employee record requires a `User` row; employee selectors and HR modules query `User` joined with `EmployeeProfile`.

---

## DEC-002: Offer Letters Stored in PostgreSQL (`OfferLetter`, `OfferLetterClause`, `OfferLetterStatusHistory`)

- **Date**: 2026-12-03
- **Context / Problem**: Offer letters were originally implemented as a frontend-only `localStorage` prototype (`vis_hrms_offer_letters_prototype_v3`), causing data to remain per-browser with no shared persistence, RBAC, or audit trail.
- **Decision Made**: Added normalized Prisma models `OfferLetter`, `OfferLetterClause`, and `OfferLetterStatusHistory` (`backend/prisma/migrations/20261203122000_add_offer_letters/migration.sql`), an Express module at `backend/src/modules/offer-letters/` (`/api/v1/offer-letters`), `offer_letters.*` permissions, and migrated `dashboard/src/lib/offerLetters.ts` + offer-letter pages to use the API.
- **Reason**: Required production-grade persistence, relational linkage to `User`/`HrDepartment`/`HrDesignation`, unique reference numbers, status history, audit logs, and role-based access control.
- **Alternatives Considered**: Storing clauses/history as flat JSON inside a single `OfferLetter` table, or keeping `localStorage`. Normalized child tables were chosen for ordered clauses and auditable status transitions.
- **Consequences**: Legacy browser `localStorage` entries from the old prototype are not automatically imported; signature images remain stored as `signatureDataUrl` text until object storage is introduced.

---

## DEC-003: Neon PostgreSQL Migrations via `prisma migrate diff` + `prisma migrate deploy`

- **Date**: 2026-12-03
- **Context / Problem**: `backend/prisma.config.ts` connects to Neon via a `-pooler` connection string. Running `npx prisma migrate dev` hung during shadow-database/lock steps against the pooled endpoint.
- **Decision Made**: Generate migration SQL using `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` into a timestamped `backend/prisma/migrations/<timestamp>_<name>/migration.sql` folder, then apply via `npx prisma migrate deploy` and `npx prisma generate`.
- **Reason**: Verified to complete reliably against the configured Neon datasource while preserving Prisma's migration history table.
- **Alternatives Considered**: Configuring a separate direct (non-pooler) `SHADOW_DATABASE_URL` in `.env` for `migrate dev`.
- **Consequences**: Developers/agents should inspect generated `migration.sql` carefully before running `prisma migrate deploy` since no separate shadow DB pre-check runs automatically.

---

## DEC-004: JWT-Only Session (`7h`) Stored in `localStorage` (`salesflow.session`)

- **Date**: Unknown (pre-existing implementation in `backend/src/modules/auth/auth.service.ts` and `dashboard/src/lib/auth.ts`)
- **Context / Problem**: Dashboard SPA needs stateless authentication across page reloads and API requests.
- **Decision Made**: Backend issues a 7-hour JWT (`jwt.sign({ sub: String(user.id) }, env.JWT_SECRET, { expiresIn: '7h' })`); frontend caches `{ token, user }` in `localStorage` (`salesflow.session`) and validates via `/api/v1/auth/me` and `Authorization: Bearer <token>`.
- **Reason**: Observed in `auth.service.ts` and `dashboard/src/lib/auth.ts`; historical rationale not documented.
- **Alternatives Considered**: Unknown (refresh tokens / HTTP-only cookie sessions are not implemented).
- **Consequences**: Users must re-authenticate after 7 hours; XSS protection and avoiding untrusted scripts are critical because tokens reside in `localStorage`.

---

## DEC-005: Antigravity Single Entry-Point Instruction Loading via `AGENTS.md`

- **Date**: 2026-12-03
- **Context / Problem**: New AI agent conversations need automatic project knowledge and workflow loading without duplicating rules across multiple files.
- **Decision Made**: Use root `AGENTS.md` (natively auto-loaded by Antigravity and compatible agents) as the single instruction entry point referencing `.ai/MEMORY.md`, `.ai/ARCHITECTURE.md`, `.ai/WORKFLOW.md`, `.ai/DECISIONS.md`, and `.ai/tasks/`.
- **Reason**: Verified in installed Antigravity customization docs (`agy-customizations/docs/rules.md`) that `AGENTS.md` is automatically discovered from CWD up to `.git` root and always active within the 24 KB per-file rule cap.
- **Alternatives Considered**: Duplicating rules into `GEMINI.md` or `.agents/rules/*.md`.
- **Consequences**: `AGENTS.md` must stay concise (well below 24,000 bytes) and free of frontmatter; detailed knowledge lives in `.ai/`.

---

## DEC-006: Separate Invoice Company Workflow Status (`Invoice.status`) from Payment Status (`Invoice.paymentStatus`)

- **Date**: 2026-12-31
- **Context / Problem**: A single `Invoice.status` column (`DRAFT`, `PENDING`, `ISSUED`, `SENT`, `PAID`, `PARTIALLY_PAID`, `OVERDUE`, `CANCELLED`) mixed internal workflow state with financial settlement state—recording payments overwrote `ISSUED`/`SENT`, and internal statuses like `DRAFT`/`PENDING`/`ISSUED`/`SENT` were stamped onto client-facing invoices and PDFs.
- **Decision Made**: Added `enum InvoicePaymentStatus` (`UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`) and `Invoice.paymentStatus` (`backend/prisma/migrations/20261231140000_separate_invoice_payment_status/migration.sql`) while retaining legacy values in PostgreSQL `InvoiceStatus` for non-destructive migration and normalizing rows to company workflow statuses (`DRAFT`, `ISSUED`, `SENT`, `CANCELLED`). Updated `backend/src/modules/invoices/` and `dashboard/src/` so payments/due dates drive `paymentStatus`, email/WhatsApp dispatch updates `status`, and client-facing invoice views/PDFs only stamp `PAID`, `PARTIALLY PAID`, `OVERDUE`, or `CANCELLED`.
- **Reason**: Preserves delivery/workflow visibility independently of payment collection and prevents internal statuses from leaking onto client-facing invoice documents.
- **Alternatives Considered**: Dropping legacy values from PostgreSQL `enum InvoiceStatus`, or hiding statuses purely in the UI without a separate `paymentStatus` column (which would still lose `SENT`/`ISSUED` state upon payment).
- **Consequences**: Backend `invoice.service.ts` normalizes legacy status inputs via `normalizeCompanyInvoiceStatus()` and resolves `OVERDUE` dynamically on read (`resolveInvoicePaymentStatus()`) without requiring a background cron to mark unpaid past-due invoices.
