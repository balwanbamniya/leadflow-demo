ALTER TYPE "public"."payment_status" ADD VALUE 'cancelled';--> statement-breakpoint
UPDATE "payments" p SET "status" = 'cancelled'
WHERE p."status" = 'created'
  AND p."razorpay_order_id" IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM "payments" newer
    WHERE newer."invoice_id" = p."invoice_id"
      AND newer."status" = 'created'
      AND newer."razorpay_order_id" IS NOT NULL
      AND (newer."created_at" > p."created_at" OR (newer."created_at" = p."created_at" AND newer."id" > p."id"))
  );--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_open_order" ON "payments" USING btree ("invoice_id") WHERE "payments"."status" = 'created' and "payments"."razorpay_order_id" is not null;