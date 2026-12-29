-- CreateEnum
CREATE TYPE "AttendanceWorkMode" AS ENUM ('OFFICE', 'WFH', 'FIELD_VISIT');

-- CreateEnum
CREATE TYPE "AttendanceSessionState" AS ENUM ('NOT_CHECKED_IN', 'WORKING', 'ON_BREAK', 'CHECKED_OUT');

-- CreateEnum
CREATE TYPE "AttendanceLogEventType" AS ENUM ('CHECK_IN', 'BREAK_START', 'BREAK_END', 'CHECK_OUT');

-- AlterTable
ALTER TABLE "hr_attendance" ADD COLUMN "activeBreakAt" TIMESTAMP(3),
ADD COLUMN "activeSessionAt" TIMESTAMP(3),
ADD COLUMN "breakMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "checkInAddress" VARCHAR(255),
ADD COLUMN "checkInIp" VARCHAR(64),
ADD COLUMN "checkInLat" DECIMAL(10,7),
ADD COLUMN "checkInLng" DECIMAL(10,7),
ADD COLUMN "checkOutAddress" VARCHAR(255),
ADD COLUMN "checkOutIp" VARCHAR(64),
ADD COLUMN "checkOutLat" DECIMAL(10,7),
ADD COLUMN "checkOutLng" DECIMAL(10,7),
ADD COLUMN "sessionState" "AttendanceSessionState" NOT NULL DEFAULT 'NOT_CHECKED_IN',
ADD COLUMN "workMode" "AttendanceWorkMode" NOT NULL DEFAULT 'OFFICE';

-- Backfill existing punch states
UPDATE "hr_attendance"
SET
  "sessionState" = CASE
    WHEN "checkIn" IS NOT NULL AND "checkOut" IS NOT NULL THEN 'CHECKED_OUT'::"AttendanceSessionState"
    WHEN "checkIn" IS NOT NULL AND "checkOut" IS NULL THEN 'WORKING'::"AttendanceSessionState"
    ELSE 'NOT_CHECKED_IN'::"AttendanceSessionState"
  END,
  "activeSessionAt" = CASE
    WHEN "checkIn" IS NOT NULL AND "checkOut" IS NULL THEN "checkIn"
    ELSE NULL
  END;

-- CreateTable
CREATE TABLE "hr_attendance_logs" (
    "id" SERIAL NOT NULL,
    "attendanceId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "eventType" "AttendanceLogEventType" NOT NULL,
    "eventAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "workMode" "AttendanceWorkMode" NOT NULL DEFAULT 'OFFICE',
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "address" VARCHAR(255),
    "ipAddress" VARCHAR(64),
    "deviceInfo" VARCHAR(255),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_attendance_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_attendance_logs_attendanceId_eventAt_idx" ON "hr_attendance_logs"("attendanceId", "eventAt");

-- CreateIndex
CREATE INDEX "hr_attendance_logs_userId_eventAt_idx" ON "hr_attendance_logs"("userId", "eventAt");

-- CreateIndex
CREATE INDEX "hr_attendance_date_sessionState_idx" ON "hr_attendance"("date", "sessionState");

-- AddForeignKey
ALTER TABLE "hr_attendance_logs" ADD CONSTRAINT "hr_attendance_logs_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "hr_attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_attendance_logs" ADD CONSTRAINT "hr_attendance_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
