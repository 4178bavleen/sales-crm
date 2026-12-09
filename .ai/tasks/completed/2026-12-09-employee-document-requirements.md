# Completed Task: Dynamic Admin-Configured Employee Document List & Self-Service Flow

- **Date**: 2026-12-09
- **Status**: COMPLETED

## Objective
Allow Admin to configure the list of employee documents (`EmployeeDocumentRequirement` / `hr_employee_document_requirements`), display that live list in the Employee Self-Service portal and Admin Employees & Documents checklist, and let both Admin and Employees upload documents against it.

## Files Created / Modified
- **Schema & Migration**:
  - `backend/prisma/schema.prisma`: Added `EmployeeDocumentRequirement` (`hr_employee_document_requirements`).
  - `backend/prisma/migrations/20261209133000_add_employee_document_requirements/migration.sql`: Deployed to Neon PostgreSQL.
- **Backend**:
  - `backend/src/modules/employee-documents/employee-document.validation.ts`: Added `createDocumentRequirementSchema`, `updateDocumentRequirementSchema`.
  - `backend/src/modules/employee-documents/employee-document.service.ts`: Added `ensureDefaultDocumentRequirements()`, `listDocumentRequirements()`, `createDocumentRequirement()`, `updateDocumentRequirement()`, `deleteDocumentRequirement()`, and made `getEmployeeDocumentOptions`, `getEmployeeDocumentSummary`, and `getEmployeeChecklist` dynamically use active requirements.
  - `backend/src/modules/employee-documents/employee-document.controller.ts` & `employee-document.routes.ts`: Added `/requirements` GET/POST/PATCH/DELETE endpoints.
- **Frontend**:
  - `dashboard/src/types/employeeDocument.ts`, `dashboard/src/lib/endpoints.ts`, `dashboard/src/lib/employeeDocuments.ts`
  - `dashboard/src/pages/employee-documents/EmployeeDocumentModals.tsx`: Added `DocumentRequirementFormModal` and dynamic `requirements` support in `EmployeeDocumentFormModal` and `EmployeeDocumentPreviewModal`.
  - `dashboard/src/pages/employee-documents/EmployeeDocuments.tsx`: Added **Document List Setup** tab + **Add Document to List** button for Admin, dynamic columns in **Employees & Documents**, and dynamic **Required Documents List** cards in Employee Self-Service view.
  - `dashboard/src/pages/employee-documents/EmployeeProfileDocumentsTab.tsx`: Passed `allRequirements` to labels & modals.

## Verification Results
- `cd backend && npx prisma validate && npx prisma migrate deploy && npx prisma generate`: Passed.
- `cd backend && npm run build`: Passed (exit code 0).
- `cd dashboard && npm run build`: Passed (exit code 0; `tsc -b && vite build`).
- `cd dashboard && npx oxlint ...` across all 6 updated frontend files: Passed with 0 errors and 5 `react(set-state-in-effect)` warnings.
- End-to-end DB verification (`verify_requirements_flow.ts`): Verified Admin creating a custom requirement (`POLICE_VERIFICATION`), Employee Self-Service options reflecting it, Employee uploading against it, Admin checklist showing it, Admin verifying it, and cleanup.
