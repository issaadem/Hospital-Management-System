-- CreateEnum
CREATE TYPE "ImagingModality" AS ENUM ('XRAY', 'CT', 'MRI', 'ULTRASOUND', 'MAMMOGRAPHY', 'FLUOROSCOPY');

-- CreateEnum
CREATE TYPE "ImagingStatus" AS ENUM ('ORDERED', 'IN_PROGRESS', 'REPORTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BloodComponent" AS ENUM ('WHOLE_BLOOD', 'RBC', 'PLATELETS', 'PLASMA');

-- CreateEnum
CREATE TYPE "BloodUnitStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'ISSUED', 'DISCARDED');

-- CreateTable
CREATE TABLE "radiology_orders" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "visit_id" UUID,
    "modality" "ImagingModality" NOT NULL,
    "body_part" TEXT NOT NULL,
    "clinical_notes" TEXT,
    "status" "ImagingStatus" NOT NULL DEFAULT 'ORDERED',
    "report" TEXT,
    "reported_by" TEXT,
    "reported_at" TIMESTAMP(3),
    "invoice_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "radiology_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_donors" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "full_name_am" TEXT,
    "blood_group" TEXT NOT NULL,
    "gender" "Gender" NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "phone" TEXT,
    "last_donated_at" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blood_donors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_units" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "donor_id" UUID,
    "unit_code" TEXT NOT NULL,
    "blood_group" TEXT NOT NULL,
    "component" "BloodComponent" NOT NULL DEFAULT 'WHOLE_BLOOD',
    "volume_ml" INTEGER NOT NULL DEFAULT 450,
    "collected_at" TEXT NOT NULL,
    "expires_at" TEXT NOT NULL,
    "screened" BOOLEAN NOT NULL DEFAULT false,
    "status" "BloodUnitStatus" NOT NULL DEFAULT 'AVAILABLE',
    "patient_id" UUID,
    "cross_match_note" TEXT,
    "transfusion_note" TEXT,
    "issued_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blood_units_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "radiology_orders_branch_id_status_idx" ON "radiology_orders"("branch_id", "status");

-- CreateIndex
CREATE INDEX "radiology_orders_patient_id_idx" ON "radiology_orders"("patient_id");

-- CreateIndex
CREATE INDEX "radiology_orders_created_at_idx" ON "radiology_orders"("created_at");

-- CreateIndex
CREATE INDEX "blood_donors_branch_id_blood_group_idx" ON "blood_donors"("branch_id", "blood_group");

-- CreateIndex
CREATE UNIQUE INDEX "blood_units_unit_code_key" ON "blood_units"("unit_code");

-- CreateIndex
CREATE INDEX "blood_units_branch_id_blood_group_status_idx" ON "blood_units"("branch_id", "blood_group", "status");

-- CreateIndex
CREATE INDEX "blood_units_expires_at_idx" ON "blood_units"("expires_at");

-- AddForeignKey
ALTER TABLE "radiology_orders" ADD CONSTRAINT "radiology_orders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "radiology_orders" ADD CONSTRAINT "radiology_orders_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_donors" ADD CONSTRAINT "blood_donors_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_units" ADD CONSTRAINT "blood_units_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_units" ADD CONSTRAINT "blood_units_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "blood_donors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_units" ADD CONSTRAINT "blood_units_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

