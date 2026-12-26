CREATE TABLE "lab_orders" ("id" UUID NOT NULL, "visit_id" UUID NOT NULL, "test_name" TEXT NOT NULL, "result" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "result_at" TIMESTAMP(3), CONSTRAINT "lab_orders_pkey" PRIMARY KEY ("id"));
CREATE INDEX "lab_orders_visit_id_idx" ON "lab_orders"("visit_id");
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
