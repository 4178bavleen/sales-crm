-- AlterTable
ALTER TABLE "salary_slip_items" ADD COLUMN     "scale" VARCHAR(80);

-- AlterTable
ALTER TABLE "salary_slips" ADD COLUMN     "dateOfBirth" DATE,
ADD COLUMN     "fatherName" VARCHAR(200);
