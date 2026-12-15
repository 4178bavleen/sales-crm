-- AlterTable
ALTER TABLE "hr_leave_requests" ADD COLUMN     "isLwp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lwpDates" JSONB,
ADD COLUMN     "lwpDays" DECIMAL(5,1) NOT NULL DEFAULT 0.0,
ADD COLUMN     "paidDays" DECIMAL(5,1) NOT NULL DEFAULT 1.0,
ADD COLUMN     "totalDays" DECIMAL(5,1) NOT NULL DEFAULT 1.0;

-- Backfill day breakdown on existing leave requests
UPDATE "hr_leave_requests" lr
SET
  "totalDays" = GREATEST(1, ("endDate"::date - "startDate"::date + 1))::decimal(5,1),
  "paidDays" = CASE
    WHEN UPPER(lr."leaveType") = 'UNPAID'
      OR EXISTS (
        SELECT 1 FROM "leave_type_policies" p
        WHERE p."id" = lr."policyId" AND p."isPaid" = false
      )
    THEN 0.0
    ELSE GREATEST(1, ("endDate"::date - "startDate"::date + 1))::decimal(5,1)
  END,
  "lwpDays" = CASE
    WHEN UPPER(lr."leaveType") = 'UNPAID'
      OR EXISTS (
        SELECT 1 FROM "leave_type_policies" p
        WHERE p."id" = lr."policyId" AND p."isPaid" = false
      )
    THEN GREATEST(1, ("endDate"::date - "startDate"::date + 1))::decimal(5,1)
    ELSE 0.0
  END,
  "isLwp" = (
    UPPER(lr."leaveType") = 'UNPAID'
    OR EXISTS (
      SELECT 1 FROM "leave_type_policies" p
      WHERE p."id" = lr."policyId" AND p."isPaid" = false
    )
  );

-- Align default Casual Leave policy to 1 day per month if still at initial seed default
UPDATE "leave_type_policies"
SET "quota" = 1.0, "period" = 'MONTHLY', "updatedAt" = NOW()
WHERE "code" = 'CASUAL' AND "quota" = 12.0 AND "period" = 'YEARLY';
