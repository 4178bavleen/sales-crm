# Completed Task: Add Offer Letter PDF Download Option on All Offer Letters Page

- **Date**: 2026-12-09
- **Status**: COMPLETED

## Objective
Provide a direct PDF download option for generated offer letters on the All Offer Letters page (`dashboard/src/pages/offer-letters/OfferLetters.tsx`), backed by a `GET /api/v1/offer-letters/:id/pdf` endpoint using `pdfkit`.

## Files Created / Modified
- `backend/src/modules/offer-letters/offer-letter.pdf.ts` (new): Added `generateOfferLetterPdfBuffer()` and `buildOfferLetterFilename()` using `pdfkit` (`pdfkit.standalone.js` loader) to render the Vibrantick letterhead, ISO/registration badge, reference number/date, greeting, opening paragraph, numbered core terms, clauses/bullets, internship stipend clauses, acceptance/closing block, signature/stamp block, and footer across A4 pages.
- `backend/src/modules/offer-letters/offer-letter.service.ts`: Added `generateOfferLetterPdf(id)`.
- `backend/src/modules/offer-letters/offer-letter.controller.ts`: Added `downloadOfferLetterPdfController` returning `Content-Type: application/pdf` and `Content-Disposition: attachment; filename="..."`.
- `backend/src/modules/offer-letters/offer-letter.routes.ts`: Mounted `GET /:id/pdf` guarded by `requirePermission('offer_letters.view')`.
- `dashboard/src/lib/endpoints.ts`: Added `ENDPOINTS.offerLetters.pdf(id)`.
- `dashboard/src/lib/offerLetters.ts`: Added `downloadOfferLetterPdf(id, referenceNumber, candidateName)` blob download helper.
- `dashboard/src/pages/offer-letters/OfferLetters.tsx`: Added Download PDF buttons with loading indicator (`downloadingId`) in the Employees Matrix cells, All Letters table rows, and Preview modal.

## Verification Results
- `cd backend && npm run build`: Passed (exit code 0; `prisma generate`, `tsc`, and `postbuild` vendor copy succeeded).
- `cd dashboard && npm run build`: Passed (exit code 0; `tsc -b && vite build` succeeded).
- `cd dashboard && npx oxlint src/lib/endpoints.ts src/lib/offerLetters.ts src/pages/offer-letters/OfferLetters.tsx`: Passed with 0 errors and 1 pre-existing warning (`react(set-state-in-effect)` on `loadData()` in `OfferLetters.tsx`). (Full-repo `npm run lint` reported pre-existing errors/warnings in unrelated files.)
- `generateOfferLetterPdfBuffer` & `generateOfferLetterPdf` verification:
  - Sample `EMPLOYEE` & `INTERN` PDFs generated valid `%PDF-` buffers (~1.55 MB).
  - Live DB records (`OfferLetter #1` `PROMOTION` and `OfferLetter #2` `INTERN`) generated valid `%PDF-` buffers (`Offer-Letter-VIS-PRM-2026-001-Gabrial-Deora.pdf`, `Offer-Letter-VIS-EMP-2026-001-Bavleen-kaur.pdf`).
