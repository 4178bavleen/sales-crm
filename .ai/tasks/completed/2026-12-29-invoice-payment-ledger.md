# Completed Task — Invoice & Client Payment Ledger (`/payments`)

- **Date**: 2026-12-29
- **Status**: COMPLETED

## Summary

Added a clean dedicated **Payments** page (`/payments`) under Finance for tracking invoice collections, payment ledger history, and pending receivables.

## Key Changes

### Backend (`backend/src/modules/invoices/`)
- `invoice.validation.ts`: Added `listInvoicePaymentsSchema` (`page`, `limit`, `search`, `paymentMethod`, `customerId`, `startDate`, `endDate`, `sortOrder`).
- `invoice.service.ts`: Added `listInvoicePayments` (paginated `InvoicePayment` ledger, collection totals, overdue balance, open receivables, grouped `customerLedgers` hierarchy `Customer -> Invoices -> Payments`, and per-invoice GST slab `taxBreakdown`) and `deleteInvoicePayment` (reverses payment, recalculates invoice `amountPaid`/`amountDue`/`status`, soft-deletes synced `FinancialTransaction`, logs audit).
- `invoice.controller.ts` & `invoice.routes.ts`: Mounted `GET /api/v1/invoices/payments` (`invoices.view`) and `DELETE /api/v1/invoices/payments/:paymentId` (`invoices.edit`) before `/:id`.

### Frontend (`dashboard/src/`)
- `lib/endpoints.ts`, `types/invoice.ts`, `lib/invoices.ts`: Added `paymentsLedger`, `deletePayment`, ledger & `CustomerLedgerNode` tree types, `fetchInvoicePaymentsLedger`, and `deleteInvoicePayment`.
- `pages/payments/CustomerLedgerTree.tsx`: Built a left-to-right master-detail flow diagram (client picker on the left -> smooth SVG Bezier `Client -> Invoices -> Payments` tree on a subtle dot-grid canvas on the right) with hover path highlighting, `All` / `Open` / `Settled` client filters, and inline `Record Payment` action for open invoices.
- `pages/payments/PaymentReport.tsx` & `pages/payments/PaymentReportPage.tsx`: Added standalone **Payment Report** page (`/payment-report` & `/payments/report`) under Finance with currency selector (when multi-currency), 4 global `StatCard` KPIs (Total Collected, Total Billed, Collection Rate, Avg. Days to Pay), monthly Billed vs Collected bar chart, payment method breakdown, Receivables Aging buckets (`Not Yet Due`, `1-30d`, `31-60d`, `60+d`), client summary table, and multi-sheet Excel (`.xlsx`) export.
- `pages/payments/GstSlabPage.tsx`: Added standalone **GST Slab** page (`/gst-slabs` & `/gst-slab`) under Finance with 4 global `StatCard` KPIs (Taxable Value, Total Billed GST, Collected GST, Pending GST), clickable **GST Slab Summary** table (`0% Exempt`, `5% GST`, `12% GST`, `18% GST`, `28% GST` with CGST/SGST/IGST/Total/Collected) filtering a clean 6-column **Invoice-Wise GST** table (`Invoice & Client`, `Slab & Mode`, `Taxable Value`, `GST Tax` with CGST+SGST/IGST split, `Collected GST`, `Total`), and **Export Excel** (`.xlsx`).
- `pages/payments/Payments.tsx`: Built clean **Payments** workspace with 4 KPI StatCards, **Payment Ledger**, **Customer Ledger**, and **Pending Receivables** tabs, search/method/date filters, **Record Payment** modal (currency-prefixed amount input, full/partial + cashflow sync), **Reverse Payment** confirmation, and CSV export.
- `App.tsx`, `components/layout/Sidebar.tsx`, `lib/search.ts`: Added `/payments` (`Payments`), `/payment-report` / `/payments/report` (`Payment Report`), and `/gst-slabs` / `/gst-slab` (`GST Slab`) routes, Finance sidebar items (with `end` matching on `/payments`), and global search entries.
- `components/ui/CelebrationWishModal.tsx`: Removed unused `User`, `canViewEmployees`, and prefixed unused `onJumpToDate` so `tsc -b` compiles cleanly.

## Verification
- `cd backend && npm run build`: exited 0.
- `cd dashboard && npm run build`: exited 0 (`tsc -b && vite build`).
- `cd dashboard && npx oxlint src/pages/payments/PaymentReport.tsx src/pages/payments/PaymentReportPage.tsx src/pages/payments/GstSlabPage.tsx src/pages/payments/Payments.tsx`: 0 errors, 1 pre-existing warning (`set-state-in-effect` in `Payments.tsx`).
- `listInvoicePayments` live verification against DB (`npx tsx`): returned `customerLedgersCount: 5` with nested invoice `taxBreakdown` (`0%` and `18%` slabs with `taxableAmount`, `cgst`, `sgst`, `igst`, `taxAmount`, `totalAmount`).
