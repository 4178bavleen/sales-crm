# Completed Task: Customer Billing Country Dropdown & Industry Field

- **Date**: 2026-12-24
- **Status**: COMPLETED
- **Objective**:
  1. Ask for Country in dropdown form in the Billing & Office Address section when creating/editing a customer/client, with country-aware State and City controls.
  2. Add a custom Industry input (with suggestions) when creating/editing a customer/client, persisted on `Company.industry`.

## Implementation Summary
- `dashboard/src/lib/locations.ts`: Added `COUNTRY_NAMES` list and `findMatchingCountry()` helper (with common ISO/abbreviation alias matching such as `IN`, `US`/`USA`, `UK`/`GB`, `UAE`).
- `backend/src/modules/customers/customer.validation.ts` & `customer.service.ts`:
  - Added `industry: optionalNullableText(100)` to `createCustomerSchema` and `updateCustomerSchema`.
  - Updated `buildCompanyUpdateData()` to persist `industry` on `Company`, included `country` and `industry` in customer `CREATE` audit logs, and added `company.address`, `company.city`, `company.state`, and `company.country` to `listCustomers` search `where.OR`.
- `dashboard/src/types/customer.ts`, `dashboard/src/types/customerForm.ts`, `dashboard/src/lib/customers.ts`: Added `industry` to customer form/option types and `createCustomer` / `updateCustomer` payloads.
- `dashboard/src/components/ui/CustomerForm.tsx`:
  - Replaced the plain `Country` text input with a `Country` `<select>` dropdown (`-- Select Country --`, `COUNTRY_NAMES`, and `Other / Custom Country...` with custom text fallback), ordered **Country → State → City** in Billing & Office Address.
  - Added `handleCountrySelect()` so Indian state/city dropdowns remain active for `India` (or unselected country) and switch `State / Province` and `City` to text inputs for other/custom countries.
  - Added an **Industry** custom text input paired with `<datalist id="customer-industry-list">` (populated from `COMPANY_INDUSTRIES` and existing companies' industries), auto-filling when selecting an existing company.
- `dashboard/src/pages/customers/Customers.tsx` & `dashboard/src/columns/customerColumns.tsx`: Wired `industry` through create/edit/save handlers, added billing address fields to client-side search, and added `Billing Address` and `Country` to `customerCsvFields`.

## Verification Results
- `cd backend && npm run build` — PASS (`prisma generate`, `tsc`, `postbuild`)
- `cd dashboard && npm run build` — PASS (`tsc -b && vite build`, 2638 modules)
- `cd dashboard && npx oxlint src/lib/locations.ts src/lib/customers.ts src/types/customer.ts src/types/customerForm.ts src/components/ui/CustomerForm.tsx src/pages/customers/Customers.tsx src/columns/customerColumns.tsx` — PASS (`0` errors; `4` pre-existing warnings in `Customers.tsx`)
