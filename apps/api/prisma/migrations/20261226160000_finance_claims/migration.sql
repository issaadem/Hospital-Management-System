CREATE TABLE "expenses" ("id" UUID NOT NULL, "branch_id" UUID NOT NULL, "date" TEXT NOT NULL, "category" TEXT NOT NULL, "amount" DECIMAL(12,2) NOT NULL, CONSTRAINT "expenses_pkey" PRIMARY KEY ("id"));
CREATE TABLE "claims" ("id" UUID NOT NULL, "branch_id" UUID NOT NULL, "invoice_id" UUID NOT NULL, "insurer" TEXT NOT NULL, "amount" DECIMAL(12,2) NOT NULL, "status" TEXT NOT NULL DEFAULT 'SUBMITTED', CONSTRAINT "claims_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "claims_invoice_id_key" ON "claims"("invoice_id");
