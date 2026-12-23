-- AlterTable
ALTER TABLE "security_settings" DROP COLUMN "mfaMethod";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "mfaPreferredMethod",
DROP COLUMN "mfaTotpEnabled",
DROP COLUMN "mfaTotpSecret",
DROP COLUMN "mfaTotpVerifiedAt";

-- DropEnum
DROP TYPE "MfaMethod";
