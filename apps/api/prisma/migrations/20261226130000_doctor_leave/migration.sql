CREATE TABLE "doctor_leaves" ("id" UUID NOT NULL, "doctor_id" UUID NOT NULL, "date" TEXT NOT NULL, CONSTRAINT "doctor_leaves_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "doctor_leaves_doctor_id_date_key" ON "doctor_leaves"("doctor_id", "date");
