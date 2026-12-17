-- CreateEnum
CREATE TYPE "SalarySlipRequestStatus" AS ENUM ('PENDING', 'FULFILLED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "salary_slip_requests" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "payMonth" INTEGER NOT NULL,
    "payYear" INTEGER NOT NULL,
    "message" TEXT,
    "status" "SalarySlipRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "fulfilledSlipId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_slip_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "salary_slip_requests_employeeId_payYear_payMonth_idx" ON "salary_slip_requests"("employeeId", "payYear", "payMonth");

-- CreateIndex
CREATE INDEX "salary_slip_requests_status_createdAt_idx" ON "salary_slip_requests"("status", "createdAt");

-- CreateIndex
CREATE INDEX "salary_slip_requests_fulfilledSlipId_idx" ON "salary_slip_requests"("fulfilledSlipId");

-- AddForeignKey
ALTER TABLE "salary_slip_requests" ADD CONSTRAINT "salary_slip_requests_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slip_requests" ADD CONSTRAINT "salary_slip_requests_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_slip_requests" ADD CONSTRAINT "salary_slip_requests_fulfilledSlipId_fkey" FOREIGN KEY ("fulfilledSlipId") REFERENCES "salary_slips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
