# Completed Task: Separate Invoice Company Status vs Payment Status

- **Date**: 2026-12-31
- **Status**: COMPLETED

## Summary

Separated internal company invoice workflow status (`Invoice.status`: `DRAFT`, `ISSUED`, `SENT`, `CANCELLED`) from financial payment settlement status (`Invoice.paymentStatus`: `UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`), while keeping client-facing invoice documents, live previews, and generated PDFs showing only payment/cancellation stamps (`PAID`, `PARTIALLY PAID`, `OVERDUE`, `CANCELLED`) and hiding internal company statuses (`DRAFT`, `PENDING`, `ISSUED`, `SENT`).

## Modified & Added Files

- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20261231140000_separate_invoice_payment_status/migration.sql`
- `backend/src/modules/invoices/invoice.validation.ts`
- `backend/src/modules/invoices/invoice.service.ts`
- `backend/src/modules/invoices/invoice.pdf.ts`
- `dashboard/src/types/invoice.ts`
- `dashboard/src/lib/invoices.ts`
- `dashboard/src/pages/invoices/InvoicesList.tsx`
- `dashboard/src/pages/invoices/InvoiceView.tsx`
- `dashboard/src/components/ui/InvoiceFormDialog.tsx`
- `.ai/DECISIONS.md`

## Verification

- `cd backend && npx prisma validate`: passed.
- `cd backend && npx prisma migrate deploy`: applied `20261231140000_separate_invoice_payment_status` (`exit 0`).
- `cd backend && npm run build` (`prisma generate && tsc` + `postbuild`): passed (`exit 0`).
- `cd dashboard && npm run build` (`tsc -b && vite build`): passed (`exit 0`, built in 5.05s).
- `cd dashboard && npx oxlint src/types/invoice.ts src/lib/invoices.ts src/pages/invoices/InvoicesList.tsx src/pages/invoices/InvoiceView.tsx src/components/ui/InvoiceFormDialog.tsx`: passed (`exit 0`, 0 errors, 14 pre-existing warnings).
