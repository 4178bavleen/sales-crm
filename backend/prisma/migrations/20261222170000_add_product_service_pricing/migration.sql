-- AlterTable
ALTER TABLE "products_services" ADD COLUMN     "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
ADD COLUMN     "unitPrice" DECIMAL(14,2);
