# Completed Task: Fix Invoice Validation Runtime Crash

- **Date**: 2026-12-21
- **Status**: COMPLETED
- **Objective**: Fix `npm run dev` startup failure in backend invoice validation.

## Root Cause
- `createInvoiceSchema` had `.superRefine(...)` and `updateInvoiceSchema` called `createInvoiceSchema.partial()`.
- Zod v4 throws: `.partial() cannot be used on object schemas containing refinements`.

## Fix
- Added unrefined `invoiceBaseSchema` in `backend/src/modules/invoices/invoice.validation.ts`.
- `createInvoiceSchema` is now `invoiceBaseSchema.superRefine(...)`.
- `updateInvoiceSchema` is now `invoiceBaseSchema.partial().extend(...).superRefine(...)`.
- Update validation allows omitted `generateDaysBefore` for partial monthly updates, but rejects explicit `null`/`NaN` when monthly recurrence is indicated.

## Verification Results
- `npx tsx -e "require('./src/modules/invoices/invoice.validation.ts'); console.log('validation module loaded')"` — PASS (`validation module loaded`)
- `npm run build` — PASS
- `npm run dev` — started successfully; output included `PostgreSQL connected successfully` and `Sales CRM API running on port 5000`; long-running watch process was terminated after startup confirmation.
