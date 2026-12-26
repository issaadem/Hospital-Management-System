-- CreateEnum
CREATE TYPE "SurgeryStatus" AS ENUM ('SCHEDULED', 'PRE_OP', 'IN_SURGERY', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeliveryType" AS ENUM ('SVD', 'CESAREAN', 'ASSISTED');

-- CreateEnum
CREATE TYPE "MaternityStatus" AS ENUM ('ANC', 'DELIVERED', 'POSTNATAL');

-- CreateTable
CREATE TABLE "surgeries" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "theatre_room" TEXT NOT NULL,
    "procedure_name" TEXT NOT NULL,
    "surgeon_name" TEXT NOT NULL,
    "anesthetist_name" TEXT,
    "team_notes" TEXT,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "status" "SurgeryStatus" NOT NULL DEFAULT 'SCHEDULED',
    "pre_op_checklist" TEXT[],
    "anesthesia_type" TEXT,
    "anesthesia_notes" TEXT,
    "operative_notes" TEXT,
    "consumables" TEXT,
    "invoice_id" UUID,
    "completed_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "surgeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maternity_cases" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "gravida" INTEGER NOT NULL DEFAULT 1,
    "para" INTEGER NOT NULL DEFAULT 0,
    "edd" TEXT,
    "status" "MaternityStatus" NOT NULL DEFAULT 'ANC',
    "anc_visits" TEXT[],
    "delivery_date" TIMESTAMP(3),
    "delivery_type" "DeliveryType",
    "outcome" TEXT,
    "newborn_name" TEXT,
    "newborn_gender" "Gender",
    "birth_weight_kg" DOUBLE PRECISION,
    "apgar_score" TEXT,
    "immunizations" TEXT[],
    "notes" TEXT,
    "invoice_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maternity_cases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "surgeries_branch_id_status_idx" ON "surgeries"("branch_id", "status");

-- CreateIndex
CREATE INDEX "surgeries_scheduled_at_idx" ON "surgeries"("scheduled_at");

-- CreateIndex
CREATE INDEX "surgeries_patient_id_idx" ON "surgeries"("patient_id");

-- CreateIndex
CREATE INDEX "maternity_cases_branch_id_status_idx" ON "maternity_cases"("branch_id", "status");

-- CreateIndex
CREATE INDEX "maternity_cases_patient_id_idx" ON "maternity_cases"("patient_id");

-- AddForeignKey
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maternity_cases" ADD CONSTRAINT "maternity_cases_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maternity_cases" ADD CONSTRAINT "maternity_cases_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

