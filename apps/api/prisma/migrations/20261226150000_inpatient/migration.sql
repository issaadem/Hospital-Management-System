CREATE TABLE "beds" ("id" UUID NOT NULL, "branch_id" UUID NOT NULL, "ward" TEXT NOT NULL, "code" TEXT NOT NULL, CONSTRAINT "beds_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "beds_branch_id_ward_code_key" ON "beds"("branch_id", "ward", "code");
CREATE TABLE "admissions" ("id" UUID NOT NULL, "branch_id" UUID NOT NULL, "patient_id" UUID NOT NULL, "bed_id" UUID NOT NULL, "reason" TEXT NOT NULL, "notes" TEXT[], "admitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "discharged_at" TIMESTAMP(3), "active_bed" TEXT, "active_patient" TEXT, CONSTRAINT "admissions_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "admissions_active_bed_key" ON "admissions"("active_bed");
CREATE UNIQUE INDEX "admissions_active_patient_key" ON "admissions"("active_patient");
