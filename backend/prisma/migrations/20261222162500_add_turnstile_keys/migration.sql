-- AlterTable
ALTER TABLE "security_settings" ADD COLUMN     "turnstileSecretKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "turnstileSiteKey" TEXT NOT NULL DEFAULT '';
