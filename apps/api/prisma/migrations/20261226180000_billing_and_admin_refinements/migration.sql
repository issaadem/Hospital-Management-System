-- AlterTable
ALTER TABLE "admissions" ADD COLUMN     "discharge_note" TEXT,
ADD COLUMN     "invoice_id" UUID;

-- AlterTable
ALTER TABLE "beds" ADD COLUMN     "daily_rate" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "dispenses" ADD COLUMN     "branch_id" UUID,
ADD COLUMN     "invoice_id" UUID,
ADD COLUMN     "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "stock_batches" ADD COLUMN     "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0;
