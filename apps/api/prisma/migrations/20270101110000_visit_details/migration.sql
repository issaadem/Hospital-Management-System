-- AlterTable
ALTER TABLE "visits" ADD COLUMN     "visit_type" TEXT,
ADD COLUMN     "symptom_duration" TEXT,
ADD COLUMN     "pain_score" INTEGER,
ADD COLUMN     "blood_sugar" DOUBLE PRECISION,
ADD COLUMN     "review_of_systems" TEXT,
ADD COLUMN     "secondary_diagnosis" TEXT,
ADD COLUMN     "procedures_done" TEXT,
ADD COLUMN     "patient_advice" TEXT,
ADD COLUMN     "referred_to" TEXT,
ADD COLUMN     "referral_reason" TEXT;
