# Completed Task: Add Pricing Fields to Products & Services

- **Date**: 2026-12-22
- **Status**: COMPLETED
- **Objective**: Add `unitPrice` and `currency` fields to Products & Services (`ProductService`), display/edit them in the catalog UI, and auto-populate proposal line-item unit prices when selecting a catalog offering.

## Implementation Summary
- **Prisma Schema & Migration**:
  - `backend/prisma/schema.prisma`: Added `unitPrice Decimal? @db.Decimal(14, 2)` and `currency String @default("INR") @db.VarChar(10)` to `ProductService`.
  - `backend/prisma/migrations/20261222170000_add_product_service_pricing/migration.sql`: Deployed to Neon PostgreSQL; regenerated Prisma Client.
- **Backend**:
  - `backend/src/modules/products-services/products-services.validation.ts` & `products-services.service.ts`: Added Zod validation for `unitPrice` and `currency`, serialized `Decimal` to `number | null`, and logged pricing fields in `AuditLog`.
  - `backend/src/modules/proposals/proposal.service.ts`: Included `unitPrice` and `currency` in `getProposalOptions()` for active products/services.
- **Frontend**:
  - `dashboard/src/lib/products-services.ts` & `dashboard/src/pages/products-services/ProductsServices.tsx`: Added formatted **Price** column, **Unit Price** & **Currency** inputs in the Create/Edit modal, and non-negative validation.
  - `dashboard/src/types/proposal.ts` & `dashboard/src/pages/proposals/Proposals.tsx`: Auto-populated proposal line-item `unitPrice` when selecting a catalog product/service that has a saved price.

## Verification Results
- `cd backend && npx prisma migrate deploy` — PASS (`20261222170000_add_product_service_pricing` applied)
- `cd backend && npx prisma validate && npm run build` — PASS
- `cd dashboard && npm run build` — PASS
- `cd dashboard && npx oxlint src/pages/products-services/ProductsServices.tsx src/lib/products-services.ts src/pages/proposals/Proposals.tsx src/types/proposal.ts` — PASS
