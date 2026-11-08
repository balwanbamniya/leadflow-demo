CREATE TYPE "public"."payment_method" AS ENUM('razorpay', 'upi', 'bank_transfer', 'card', 'cash', 'cheque', 'other');--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "auto_invoice_reminders" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "currency" text DEFAULT 'INR' NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "void_reason" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "reminder_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "last_reminder_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "method" "payment_method" DEFAULT 'razorpay' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "reference" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "recorded_by" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "receipt_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "currency" text DEFAULT 'INR' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "payments" SET "method" = ("razorpay_response"->>'method')::"payment_method" WHERE "razorpay_response"->>'manual' = 'true' AND "razorpay_response"->>'method' IN ('cash', 'bank_transfer', 'cheque', 'other');--> statement-breakpoint
UPDATE "payments" SET "notes" = "razorpay_response"->>'note' WHERE "razorpay_response"->>'manual' = 'true' AND coalesce("razorpay_response"->>'note', '') <> '';--> statement-breakpoint
UPDATE "payments" SET "paid_at" = "created_at" WHERE "status" IN ('captured', 'refunded');--> statement-breakpoint
UPDATE "invoices" SET "sent_at" = "created_at" WHERE "status" <> 'draft';--> statement-breakpoint
UPDATE "invoices" SET "paid_at" = (SELECT max("paid_at") FROM "payments" WHERE "payments"."invoice_id" = "invoices"."id" AND "payments"."status" = 'captured') WHERE "status" = 'paid';
