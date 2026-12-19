ALTER TYPE "public"."event_kind" ADD VALUE 'ad_settle';--> statement-breakpoint
CREATE TABLE "ad_watches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"player_id" uuid,
	"placement" text NOT NULL,
	"context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'ISSUED' NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone,
	"granted_at" timestamp with time zone,
	"transaction_id" text,
	"ad_unit" text,
	"outcome" jsonb,
	CONSTRAINT "ad_watches_status_check" CHECK ("ad_watches"."status" IN ('ISSUED', 'VERIFIED', 'GRANTED', 'VOID')),
	CONSTRAINT "ad_watches_verified_check" CHECK (("ad_watches"."status" = 'ISSUED') = ("ad_watches"."verified_at" IS NULL)),
	CONSTRAINT "ad_watches_transaction_check" CHECK (("ad_watches"."verified_at" IS NULL) = ("ad_watches"."transaction_id" IS NULL)),
	CONSTRAINT "ad_watches_granted_check" CHECK (("ad_watches"."status" = 'GRANTED') = ("ad_watches"."granted_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "ad_watches" ADD CONSTRAINT "ad_watches_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_watches" ADD CONSTRAINT "ad_watches_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_watches_transaction_idx" ON "ad_watches" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "ad_watches_verified_idx" ON "ad_watches" USING btree ("account_id","verified_at") WHERE "ad_watches"."verified_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ad_watches_issued_idx" ON "ad_watches" USING btree ("issued_at");--> statement-breakpoint
CREATE INDEX "ad_watches_player_idx" ON "ad_watches" USING btree ("player_id");