-- CreateEnum
CREATE TYPE "TriageLevel" AS ENUM ('RED', 'YELLOW', 'GREEN');

-- CreateEnum
CREATE TYPE "ArrivalMode" AS ENUM ('WALK_IN', 'AMBULANCE', 'REFERRED');

-- CreateEnum
CREATE TYPE "EmergencyStatus" AS ENUM ('WAITING', 'IN_TREATMENT', 'STABILIZED', 'ADMITTED', 'TRANSFERRED', 'DISCHARGED');

-- CreateTable
CREATE TABLE "emergency_cases" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "triage_level" "TriageLevel" NOT NULL,
    "arrival_mode" "ArrivalMode" NOT NULL DEFAULT 'WALK_IN',
    "chief_complaint" TEXT NOT NULL,
    "vitals" TEXT,
    "status" "EmergencyStatus" NOT NULL DEFAULT 'WAITING',
    "notes" TEXT[],
    "disposition" TEXT,
    "invoice_id" UUID,
    "arrived_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seen_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_by_id" UUID,

    CONSTRAINT "emergency_cases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "emergency_cases_branch_id_status_idx" ON "emergency_cases"("branch_id", "status");

-- CreateIndex
CREATE INDEX "emergency_cases_patient_id_idx" ON "emergency_cases"("patient_id");

-- CreateIndex
CREATE INDEX "emergency_cases_arrived_at_idx" ON "emergency_cases"("arrived_at");

-- AddForeignKey
ALTER TABLE "emergency_cases" ADD CONSTRAINT "emergency_cases_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_cases" ADD CONSTRAINT "emergency_cases_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

