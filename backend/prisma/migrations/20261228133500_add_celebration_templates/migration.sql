-- CreateEnum
CREATE TYPE "CelebrationTemplateType" AS ENUM ('BIRTHDAY', 'WORK_ANNIVERSARY');

-- CreateTable
CREATE TABLE "celebration_templates" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "type" "CelebrationTemplateType" NOT NULL,
    "milestoneYear" INTEGER,
    "imagePath" VARCHAR(500) NOT NULL,
    "imageData" BYTEA,
    "imageMimeType" VARCHAR(100),
    "photoX" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "photoY" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "photoSize" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "photoShape" VARCHAR(20) NOT NULL DEFAULT 'CIRCLE',
    "photoBorderColor" VARCHAR(30) NOT NULL DEFAULT '#ffffff',
    "photoBorderWidth" INTEGER NOT NULL DEFAULT 6,
    "nameX" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "nameY" DOUBLE PRECISION NOT NULL DEFAULT 66,
    "nameColor" VARCHAR(30) NOT NULL DEFAULT '#0f172a',
    "nameFontSize" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "messageX" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "messageY" DOUBLE PRECISION NOT NULL DEFAULT 75,
    "messageColor" VARCHAR(30) NOT NULL DEFAULT '#475569',
    "messageFontSize" DOUBLE PRECISION NOT NULL DEFAULT 2.7,
    "defaultMessage" VARCHAR(300),
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" INTEGER,
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "celebration_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "celebration_templates_type_milestoneYear_idx" ON "celebration_templates"("type", "milestoneYear");

-- CreateIndex
CREATE INDEX "celebration_templates_isActive_idx" ON "celebration_templates"("isActive");

-- AddForeignKey
ALTER TABLE "celebration_templates" ADD CONSTRAINT "celebration_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "celebration_templates" ADD CONSTRAINT "celebration_templates_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
