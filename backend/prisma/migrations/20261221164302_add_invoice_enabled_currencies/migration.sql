-- AlterTable
ALTER TABLE "invoice_settings" ADD COLUMN "enabledCurrencies" TEXT[] NOT NULL DEFAULT ARRAY['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD']::TEXT[];
