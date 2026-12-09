-- CreateTable
CREATE TABLE "hr_employee_document_requirements" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "isMandatory" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_employee_document_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_document_requirements_code_key" ON "hr_employee_document_requirements"("code");

-- CreateIndex
CREATE INDEX "hr_employee_document_requirements_isActive_sortOrder_idx" ON "hr_employee_document_requirements"("isActive", "sortOrder");

-- AddForeignKey
ALTER TABLE "hr_employee_document_requirements" ADD CONSTRAINT "hr_employee_document_requirements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
