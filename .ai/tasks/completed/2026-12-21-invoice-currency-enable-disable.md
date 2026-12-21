# Completed Task: Invoice Currency Enable/Disable Settings

- **Date**: 2026-12-21
- **Status**: COMPLETED
- **Objective**: List supported currencies in Invoice Settings with enable/disable toggles persisted in PostgreSQL, and restrict the invoice generation page to fetch only enabled currencies.

## Implemented
- **Schema & Migration**:
  - Added `enabledCurrencies String[] @default(["INR", "USD", "EUR", "GBP", "AED", "CAD", "AUD", "SGD"])` to `InvoiceSetting` in `backend/prisma/schema.prisma`.
  - Created BOM-free migration `backend/prisma/migrations/20261221164302_add_invoice_enabled_currencies/migration.sql` and applied via `npx prisma migrate deploy`.
- **Backend (`backend/src/modules/invoices/`)**:
  - `invoice.validation.ts`: Added `enabledCurrencies` validation (`min(1)`) on `updateInvoiceSettingsSchema`; made `currency` optional in `createInvoiceSchema` so omitted currencies default to the first enabled currency (`INR` if enabled).
  - `invoice.service.ts`: Updated `getSupportedCurrencies({ includeDisabled })` to read `InvoiceSetting.enabledCurrencies` and return only enabled currencies by default (or all currencies with `enabled: boolean` when `includeDisabled: true`), plus `defaultCurrency`. Updated `updateInvoiceSettings`, `createInvoice`, `updateInvoice`, and `generateInvoiceFromDeal` to validate/persist `enabledCurrencies` and enforce enabled currencies on new/changed invoice currencies while preserving existing invoices' currencies.
  - `invoice.controller.ts`: Updated `getSupportedCurrenciesController` to accept `?includeDisabled=true` and return `{ success: true, data: { currencies, defaultCurrency } }`.
- **Frontend (`dashboard/src/`)**:
  - `types/invoice.ts` & `lib/invoices.ts`: Added `enabled?: boolean` to `InvoiceCurrency`, `enabledCurrencies?: string[]` to `InvoiceSetting`, and `includeDisabled` parameter to `fetchInvoiceCurrencies()`.
  - `pages/invoices/InvoiceSettings.tsx`: Added the `Supported Invoice Currencies` section listing all supported currencies with enable/disable toggle switches, enabled count badge, `Enable All` action, and guard preventing disabling the last remaining currency.
  - `components/ui/InvoiceFormDialog.tsx`: Keeps `fetchInvoiceCurrencies()` (enabled currencies only), selects `defaultCurrency` (or first enabled currency) on create, and preserves an existing disabled currency via a fallback `<option>` when editing legacy invoices.

## Verification Results
- `cd backend && npx prisma validate` — PASS
- `cd backend && npx prisma migrate deploy` — PASS (`20261221164302_add_invoice_enabled_currencies` applied)
- `cd backend && npm run build` (`prisma generate` + `tsc` + `postbuild`) — PASS
- `cd dashboard && npm run build` (`tsc -b && vite build`) — PASS
- `cd dashboard && npm run lint` — Exited 1 due to pre-existing `react-hooks`/`no-useless-escape`/`react` errors across unrelated pages and the pre-existing `rules-of-hooks` early return in `InvoiceSettings.tsx`.
- Read-only `node` verification against `backend/dist/modules/invoices/invoice.service.js` and Neon DB — PASS (`enabledCurrencies`, filtered currencies, and `includeDisabled: true` output verified).
