ALTER TABLE "user" ADD COLUMN "digest_sent_on" date;--> statement-breakpoint
CREATE INDEX "rate_limits_window_start_idx" ON "rate_limits" USING btree ("window_start");