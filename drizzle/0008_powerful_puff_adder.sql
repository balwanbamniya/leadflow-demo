CREATE TYPE "public"."conversation_channel" AS ENUM('whatsapp', 'email', 'portal');--> statement-breakpoint
CREATE TYPE "public"."conversation_status" AS ENUM('open', 'snoozed', 'closed');--> statement-breakpoint
CREATE TYPE "public"."message_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."message_status" AS ENUM('received', 'queued', 'sent', 'delivered', 'read', 'failed');--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"channel" "conversation_channel" NOT NULL,
	"external_key" text NOT NULL,
	"contact_name" text,
	"customer_id" uuid,
	"lead_id" uuid,
	"assigned_to" text,
	"status" "conversation_status" DEFAULT 'open' NOT NULL,
	"unread_count" integer DEFAULT 0 NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_inbound_at" timestamp with time zone,
	"last_message_preview" text,
	"subject" text,
	"reply_token" text DEFAULT replace(gen_random_uuid()::text, '-', '') NOT NULL,
	"opted_out_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "message_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"whatsapp_template_name" text,
	"whatsapp_language" text DEFAULT 'en' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" DROP CONSTRAINT "messages_sender_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "customer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "sender_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "whatsapp_auto_reply" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "conversation_id" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "direction" "message_direction" DEFAULT 'outbound' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "channel" "conversation_channel" DEFAULT 'portal' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "subject" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "status" "message_status" DEFAULT 'sent' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "template_name" text;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_channel_key_idx" ON "conversations" USING btree ("channel","external_key");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_reply_token_idx" ON "conversations" USING btree ("reply_token");--> statement-breakpoint
CREATE INDEX "conversations_last_message_idx" ON "conversations" USING btree ("last_message_at");--> statement-breakpoint
CREATE INDEX "conversations_assigned_idx" ON "conversations" USING btree ("assigned_to");--> statement-breakpoint
CREATE INDEX "conversations_customer_idx" ON "conversations" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "conversations_lead_idx" ON "conversations" USING btree ("lead_id");--> statement-breakpoint
CREATE UNIQUE INDEX "message_templates_key_idx" ON "message_templates" USING btree ("key");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "messages_conversation_created_idx" ON "messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "messages_external_id_idx" ON "messages" USING btree ("external_id");--> statement-breakpoint
-- Existing portal messages become one portal conversation per customer.
INSERT INTO "conversations" ("channel", "external_key", "contact_name", "customer_id", "last_message_at", "last_inbound_at", "last_message_preview", "unread_count")
SELECT 'portal', c."id"::text, c."name", c."id", max(m."created_at"),
  max(m."created_at") FILTER (WHERE m."sender_id" = c."user_id"),
  (array_agg(left(m."body", 140) ORDER BY m."created_at" DESC))[1],
  count(*) FILTER (WHERE m."sender_id" = c."user_id" AND NOT m."is_read")
FROM "messages" m JOIN "customers" c ON c."id" = m."customer_id"
GROUP BY c."id";--> statement-breakpoint
UPDATE "messages" m SET
  "conversation_id" = cv."id",
  "channel" = 'portal',
  "direction" = CASE WHEN m."sender_id" = c."user_id" THEN 'inbound'::message_direction ELSE 'outbound'::message_direction END,
  "status" = CASE WHEN m."sender_id" = c."user_id" THEN 'received'::message_status ELSE 'sent'::message_status END
FROM "customers" c, "conversations" cv
WHERE c."id" = m."customer_id" AND cv."channel" = 'portal' AND cv."external_key" = c."id"::text;--> statement-breakpoint
-- Starter canned replies; owners edit them under Settings → Inbox.
INSERT INTO "message_templates" ("key", "name", "body", "sort_order") VALUES
  ('welcome', 'Thanks for getting in touch', 'Hi {{name}}, thanks for getting in touch! You can pick a time that suits you here: {{booking_link}} — or reply with a few details and we''ll send a quote.', 1),
  ('booking_link', 'Booking link', 'Hi {{name}}, here''s the link to book a time with us: {{booking_link}}', 2),
  ('quote_link', 'Your quote', 'Hi {{name}}, your quote is ready. You can view and accept it here: {{quote_link}}', 3),
  ('invoice_link', 'Your invoice', 'Hi {{name}}, here''s your invoice. You can pay securely online: {{pay_link}}', 4)
ON CONFLICT DO NOTHING;
