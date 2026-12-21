# Completed Task: Invoice Status, Recurring Generation, and Payment Reminders

- **Date**: 2026-12-21
- **Status**: COMPLETED (build-verified; migration not applied)
- **Objective**: Add invoice status options (`PENDING`, `PAID`, blank/default), one-time vs monthly billing with configurable generation lead time, and payment reminder actions.
- **Scope**: Invoice Prisma schema/migration, backend validation/service/scheduler, dashboard types/form/list/detail view.

## Implemented
- Added `PENDING` to `InvoiceStatus`; invoice create can omit status and retain Prisma default.
- Added `InvoiceBillingType` (`ONE_TIME`, `MONTHLY`) and recurrence fields to `Invoice`.
- Added backend monthly recurrence scheduling via `processRecurringInvoices()` and scheduler hook.
- Added dashboard invoice form controls for status, billing type, `generateDaysBefore`, and optional recurrence end date.
- Added invoice list badges/filter support for `PENDING`.
- Added `Reminder (Email)` and `Reminder (WhatsApp)` buttons on invoice detail view. They prefill the existing email/WhatsApp send modals with an outstanding-payment reminder using invoice number, due date, and amount due. Buttons show only when `amountDue > 0`.

## Files / Modules Affected
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20261221153109_add_pending_invoice_status/migration.sql`
- `backend/prisma/migrations/20261221154504_add_invoice_recurrence_fields/migration.sql`
- `backend/src/modules/invoices/invoice.validation.ts`
- `backend/src/modules/invoices/invoice.service.ts`
- `backend/src/common/services/reminder-scheduler.service.ts`
- `dashboard/src/types/invoice.ts`
- `dashboard/src/components/ui/InvoiceFormDialog.tsx`
- `dashboard/src/pages/invoices/InvoicesList.tsx`
- `dashboard/src/pages/invoices/InvoiceView.tsx`

## Verification Results
- `cd backend && npx prisma validate` — PASS
- `cd backend && npx prisma generate` — PASS
- `cd backend && npm run build` — PASS
- `cd dashboard && npm run build` — PASS after reminder UI changes
- `cd dashboard && npm run lint` — FAIL due pre-existing conditional-hook errors in `src/pages/invoices/InvoiceSettings.tsx` and `src/pages/audit-logs/AuditLogs.tsx`; no new errors in `InvoiceView.tsx`.

## Pending / Caveats
- Migrations were created but not applied (`prisma migrate deploy` not run).
- Monthly auto-generation runs only in the long-running server scheduler (`backend/src/server.ts`), not Vercel serverless.
- Reminders are manual actions from the invoice detail view; automatic scheduled reminders were not implemented.
