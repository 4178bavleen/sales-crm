-- CreateEnum
CREATE TYPE "MfaMethod" AS ENUM ('EMAIL_OTP', 'AUTHENTICATOR_APP', 'BOTH');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "mfaPreferredMethod" "MfaMethod",
ADD COLUMN     "mfaTotpEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mfaTotpSecret" TEXT,
ADD COLUMN     "mfaTotpVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "security_settings" (
    "id" SERIAL NOT NULL,
    "captchaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "mfaMethod" "MfaMethod" NOT NULL DEFAULT 'EMAIL_OTP',
    "mfaCodeExpiryMinutes" INTEGER NOT NULL DEFAULT 10,
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "security_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_challenges" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "userId" INTEGER,
    "codeHash" TEXT NOT NULL,
    "payload" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auth_challenges_type_expiresAt_idx" ON "auth_challenges"("type", "expiresAt");

-- CreateIndex
CREATE INDEX "auth_challenges_userId_type_idx" ON "auth_challenges"("userId", "type");

-- AddForeignKey
ALTER TABLE "auth_challenges" ADD CONSTRAINT "auth_challenges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
