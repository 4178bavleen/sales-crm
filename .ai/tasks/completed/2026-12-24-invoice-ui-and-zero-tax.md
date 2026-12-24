# Completed Task: Invoice Creation UI Simplification, GST Tab Highlight & Zero/Exempt Tax Hiding

- **Date**: 2026-12-24
- **Status**: COMPLETED
- **Objective**:
  1. Fix `Set GST` tab active highlight when selecting GST slabs in `InvoiceFormDialog.tsx`.
  2. Simplify the invoice creation/edit form layout.
  3. Hide `0%` tax columns/fields and `0%` discount columns/rows on invoices (Live Preview, Invoice View/Print, PDF, and Email) when tax or discount is `0` / `EXEMPT`.

## Implementation Summary
- `dashboard/src/components/ui/InvoiceFormDialog.tsx`:
  - Added `activeGstRate` and dynamic active styling across all 5 `Set GST:` pills (`18%`, `12%`, `5%`, `28%`, `0%`).
  - Simplified `Client & Invoice Details`, compact 2-row `Line Items` cards, and `Notes, Discount & Totals` layout.
  - Added `hasPreviewTax` and `hasPreviewDiscount` so `Place of Supply`, the `Tax` column (`0%` cells), the `Disc` column, and the `Discount: 0.00%` summary line are omitted in Live Design Preview when `0` / `EXEMPT`.
- `dashboard/src/pages/invoices/InvoiceView.tsx`:
  - Omitted `GST Tax Mode` in Invoice Timeline, `GST %` column/cells, `Disc %` column/cells, and `Discount: 0.00%` summary row when `0` / `EXEMPT`.
- `backend/src/modules/invoices/invoice.pdf.ts`:
  - Omitted `GST Tax Mode` in Invoice Timeline, `TAX %` column/cells, `DISC %` column/cells, and `Discount: 0.00%` summary line when `0` / `EXEMPT`, redistributing column widths cleanly across all 4 `(hasItemDiscount, hasTax)` combinations and adjusting PDF `Subject`.
- `backend/src/modules/invoices/invoice.service.ts`:
  - Adjusted email subject and `Official Invoice & Receipt` subtitle when `hasTax` is false.

## Verification Results
- `cd backend && npm run build` — PASS (`prisma generate`, `tsc`, `postbuild`)
- `cd dashboard && npm run build` — PASS (`tsc -b && vite build`, 2639 modules)
- `cd dashboard && npx oxlint src/components/ui/InvoiceFormDialog.tsx src/pages/invoices/InvoiceView.tsx` — PASS (`0` errors; `9` pre-existing warnings)
