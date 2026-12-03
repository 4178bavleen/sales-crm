-- CreateEnum
CREATE TYPE "OfferLetterType" AS ENUM ('EMPLOYEE', 'INTERN', 'PROMOTION', 'SALARY_REVISION');

-- CreateEnum
CREATE TYPE "OfferLetterStatus" AS ENUM ('DRAFT', 'ISSUED', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "OfferWorkMode" AS ENUM ('ON_SITE', 'WORK_FROM_HOME', 'REMOTE');

-- CreateEnum
CREATE TYPE "OfferSalaryPeriod" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateTable
CREATE TABLE "offer_letters" (
    "id" SERIAL NOT NULL,
    "referenceNumber" VARCHAR(80) NOT NULL,
    "letterType" "OfferLetterType" NOT NULL DEFAULT 'EMPLOYEE',
    "status" "OfferLetterStatus" NOT NULL DEFAULT 'DRAFT',
    "issueDate" DATE NOT NULL,
    "joiningDate" DATE NOT NULL,
    "validUntil" DATE,
    "duration" VARCHAR(100) NOT NULL,
    "employeeId" INTEGER,
    "candidateName" VARCHAR(200) NOT NULL,
    "candidateEmail" VARCHAR(200),
    "candidatePhone" VARCHAR(50),
    "departmentId" INTEGER,
    "designationId" INTEGER,
    "designation" VARCHAR(200) NOT NULL,
    "employmentType" "OfferWorkMode" NOT NULL DEFAULT 'ON_SITE',
    "reportingManagerId" INTEGER,
    "reportingManager" VARCHAR(200) NOT NULL,
    "workingHours" VARCHAR(255) NOT NULL DEFAULT '10:00 AM to 6:30 PM, Monday to Friday',
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "salaryPeriod" "OfferSalaryPeriod" NOT NULL DEFAULT 'MONTHLY',
    "salaryAmount" DECIMAL(14,2) NOT NULL,
    "incentiveNote" TEXT,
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
    "introParagraph" TEXT,
    "employeeSubIntro" TEXT,
    "termsHeading" TEXT,
    "stipendSectionTitle" VARCHAR(255),
    "stipendClauses" JSONB,
    "acceptanceNote" TEXT,
    "closingSalutation" TEXT,
    "closingDepartment" VARCHAR(150),
    "signatoryName" VARCHAR(200) NOT NULL,
    "signatoryDesignation" VARCHAR(200) NOT NULL,
    "signatureDataUrl" TEXT,
    "issuedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "declinedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "statusReason" TEXT,
    "createdById" INTEGER,
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "offer_letters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer_letter_clauses" (
    "id" SERIAL NOT NULL,
    "offerLetterId" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "title" VARCHAR(255) NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "bullets" JSONB,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "offer_letter_clauses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer_letter_status_history" (
    "id" SERIAL NOT NULL,
    "offerLetterId" INTEGER NOT NULL,
    "fromStatus" "OfferLetterStatus",
    "toStatus" "OfferLetterStatus" NOT NULL,
    "changedById" INTEGER,
    "note" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_letter_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "offer_letters_referenceNumber_key" ON "offer_letters"("referenceNumber");

-- CreateIndex
CREATE INDEX "offer_letters_employeeId_idx" ON "offer_letters"("employeeId");

-- CreateIndex
CREATE INDEX "offer_letters_reportingManagerId_idx" ON "offer_letters"("reportingManagerId");

-- CreateIndex
CREATE INDEX "offer_letters_departmentId_idx" ON "offer_letters"("departmentId");

-- CreateIndex
CREATE INDEX "offer_letters_designationId_idx" ON "offer_letters"("designationId");

-- CreateIndex
CREATE INDEX "offer_letters_letterType_status_idx" ON "offer_letters"("letterType", "status");

-- CreateIndex
CREATE INDEX "offer_letters_issueDate_idx" ON "offer_letters"("issueDate");

-- CreateIndex
CREATE INDEX "offer_letters_deletedAt_idx" ON "offer_letters"("deletedAt");

-- CreateIndex
CREATE INDEX "offer_letter_clauses_offerLetterId_sortOrder_idx" ON "offer_letter_clauses"("offerLetterId", "sortOrder");

-- CreateIndex
CREATE INDEX "offer_letter_status_history_offerLetterId_changedAt_idx" ON "offer_letter_status_history"("offerLetterId", "changedAt");

-- AddForeignKey
ALTER TABLE "offer_letters" ADD CONSTRAINT "offer_letters_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letters" ADD CONSTRAINT "offer_letters_reportingManagerId_fkey" FOREIGN KEY ("reportingManagerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letters" ADD CONSTRAINT "offer_letters_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "hr_departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letters" ADD CONSTRAINT "offer_letters_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "hr_designations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letters" ADD CONSTRAINT "offer_letters_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letters" ADD CONSTRAINT "offer_letters_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letter_clauses" ADD CONSTRAINT "offer_letter_clauses_offerLetterId_fkey" FOREIGN KEY ("offerLetterId") REFERENCES "offer_letters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letter_status_history" ADD CONSTRAINT "offer_letter_status_history_offerLetterId_fkey" FOREIGN KEY ("offerLetterId") REFERENCES "offer_letters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_letter_status_history" ADD CONSTRAINT "offer_letter_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
