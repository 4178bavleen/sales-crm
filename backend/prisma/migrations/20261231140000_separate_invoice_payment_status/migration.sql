-- CreateEnum
CREATE TYPE "InvoicePaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE');

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN "paymentStatus" "InvoicePaymentStatus" NOT NULL DEFAULT 'UNPAID';

-- CreateIndex
CREATE INDEX "invoices_paymentStatus_idx" ON "invoices"("paymentStatus");

-- Backfill paymentStatus from existing payment/due state and legacy status
UPDATE "invoices"
SET "paymentStatus" = CASE
  WHEN "status" = 'PAID' OR ("amountDue" <= 0 AND ("amountPaid" > 0 OR "grandTotal" <= 0)) THEN 'PAID'::"InvoicePaymentStatus"
  WHEN "status" = 'PARTIALLY_PAID' OR ("amountPaid" > 0 AND "amountDue" > 0) THEN 'PARTIALLY_PAID'::"InvoicePaymentStatus"
  WHEN ("status" = 'OVERDUE' OR ("dueDate" < CURRENT_DATE AND "status" NOT IN ('DRAFT', 'CANCELLED'))) AND "amountDue" > 0 THEN 'OVERDUE'::"InvoicePaymentStatus"
  ELSE 'UNPAID'::"InvoicePaymentStatus"
END;

-- Normalize company workflow status for rows previously holding payment statuses
UPDATE "invoices"
SET "status" = CASE
  WHEN "emailSentAt" IS NOT NULL OR "whatsappSentAt" IS NOT NULL THEN 'SENT'::"InvoiceStatus"
  ELSE 'ISSUED'::"InvoiceStatus"
END
WHERE "status" IN ('PAID', 'PARTIALLY_PAID', 'OVERDUE', 'PENDING');
