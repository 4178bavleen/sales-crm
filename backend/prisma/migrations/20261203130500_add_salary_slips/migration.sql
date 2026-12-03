-- CreateEnum
CREATE TYPE "SalarySlipStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SalarySlipItemType" AS ENUM ('EARNING', 'DEDUCTION');

-- CreateTable
CREATE TABLE "salary_slips" (
    "id" SERIAL NOT NULL,
    "slipNumber" VARCHAR(80) NOT NULL,
    "status" "SalarySlipStatus" NOT NULL DEFAULT 'DRAFT',
    "payMonth" INTEGER NOT NULL,
    "payYear" INTEGER NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "issueDate" DATE NOT NULL,
    "paidAt" TIMESTAMP(3),
    "paymentMethod" "TransactionPaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
    "paymentReference" VARCHAR(120),
    "employeeId" INTEGER,
    "employeeName" VARCHAR(200) NOT NULL,
    "employeeEmail" VARCHAR(200),
    "employeeCode" VARCHAR(80),
    "departmentId" INTEGER,
    "departmentName" VARCHAR(150),
    "designationId" INTEGER,
    "designation" VARCHAR(200) NOT NULL,
    "joiningDate" DATE,
    "panNumber" VARCHAR(50),
    "bankName" VARCHAR(150),
    "bankAccountNumber" VARCHAR(80),
    "bankIfscCode" VARCHAR(40),
    "totalDays" DECIMAL(5,1) NOT NULL DEFAULT 30,
    "paidDays" DECIMAL(5,1) NOT NULL DEFAULT 30,
    "lopDays" DECIMAL(5,1) NOT NULL DEFAULT 0,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "grossEarnings" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "netPay" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "companyName" VARCHAR(255) NOT NULL DEFAULT 'Vibrantick Infotech Solutions',
    "companyAddressLine1" VARCHAR(255),
    "companyAddressLine2" VARCHAR(255),
    "companyEmail" VARCHAR(255),
    "companyPhone1" VARCHAR(50),
    "companyPhone2" VARCHAR(50),
    "companyWebsite" VARCHAR(255),
    "registrationNumber" VARCHAR(100),
    "companyLogo" VARCHAR(500),
    "showIsoBadge" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "signatoryName" VARCHAR(200) NOT NULL DEFAULT 'Auth. Signatory',
    "signatoryDesignation" VARCHAR(200) NOT NULL DEFAULT 'Auth. Signatory',
    "signatureDataUrl" TEXT,
    "issuedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "statusReason" TEXT,
    "createdById" INTEGER,
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "salary_slips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_slip_items" (
    "id" SERIAL NOT NULL,
    "salarySlipId" INTEGER NOT NULL,
    "type" "SalarySlipItemType" NOT NULL,
    "label" VARCHAR(150) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "salary_slip_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_slip_status_history" (
    "id" SERIAL NOT NULL,
    "salarySlipId" INTEGER NOT NULL,
    "fromStatus" "SalarySlipStatus",
    "toStatus" "SalarySlipStatus" NOT NULL,
    "changedById" INTEGER,
    "note" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salary_slip_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "salary_slips_slipNumber_key" ON "salary_slips"("slipNumber");

-- CreateIndex
CREATE INDEX "salary_slips_employeeId_payYear_payMonth_idx" ON "salary_slips"("employeeId", "payYear", "payMonth");

-- CreateIndex
CREATE INDEX "salary_slips_payYear_payMonth_status_idx" ON "salary_slips"("payYear", "payMonth", "status");

-- CreateIndex
CREATE INDEX "salary_slips_departmentId_idx" ON "salary_slips"("departmentId");

-- CreateIndex
CREATE INDEX "salary_slips_designationId_idx" ON "salary_slips"("designationId");

-- CreateIndex
CREATE INDEX "salary_slips_deletedAt_idx" ON "salary_slips"("deletedAt");

-- CreateIndex
CREATE INDEX "salary_slip_items_salarySlipId_type_sortOrder_idx" ON "salary_slip_items"("salarySlipId", "type", "sortOrder");

-- CreateIndex
CREATE INDEX "salary_slip_status_history_salarySlipId_changedAt_idx" ON "salary_slip_status_history"("salarySlipId", "changedAt");

-- AddForeignKey
ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "hr_departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "hr_designations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slips" ADD CONSTRAINT "salary_slips_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slip_items" ADD CONSTRAINT "salary_slip_items_salarySlipId_fkey" FOREIGN KEY ("salarySlipId") REFERENCES "salary_slips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slip_status_history" ADD CONSTRAINT "salary_slip_status_history_salarySlipId_fkey" FOREIGN KEY ("salarySlipId") REFERENCES "salary_slips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slip_status_history" ADD CONSTRAINT "salary_slip_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
