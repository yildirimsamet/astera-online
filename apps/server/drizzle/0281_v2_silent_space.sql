ALTER TABLE "v2_bases" ADD COLUMN "seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_bases" ADD COLUMN "silent_since" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "v2_bases_seen_idx" ON "v2_bases" USING btree ("seen_at") WHERE "v2_bases"."silent_since" is null;
