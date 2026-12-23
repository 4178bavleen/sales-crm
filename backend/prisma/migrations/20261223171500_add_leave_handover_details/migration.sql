-- AlterTable
ALTER TABLE "hr_leave_requests" ADD COLUMN     "handoverEmployeeId" INTEGER,
ADD COLUMN     "handoverNotes" TEXT;

-- CreateIndex
CREATE INDEX "hr_leave_requests_handoverEmployeeId_idx" ON "hr_leave_requests"("handoverEmployeeId");

-- AddForeignKey
ALTER TABLE "hr_leave_requests" ADD CONSTRAINT "hr_leave_requests_handoverEmployeeId_fkey" FOREIGN KEY ("handoverEmployeeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
