CREATE TABLE "revenuecat_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"account_id" uuid,
	"product_id" text NOT NULL,
	"store_transaction_id" text,
	"environment" text NOT NULL,
	"currency" text,
	"price_in_purchased_currency" real,
	"price_usd" real,
	"status" text NOT NULL,
	"payload" jsonb NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revenuecat_events_status_check" CHECK ("revenuecat_events"."status" IN ('PROCESSED', 'IGNORED', 'REVERSED'))
);
--> statement-breakpoint
ALTER TABLE "v2_gem_ledger" DROP CONSTRAINT "v2_gem_ledger_balance";--> statement-breakpoint
ALTER TABLE "revenuecat_events" ADD CONSTRAINT "revenuecat_events_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "revenuecat_events_tx_type_uniq" ON "revenuecat_events" USING btree ("store_transaction_id","type") WHERE "revenuecat_events"."store_transaction_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "revenuecat_events_account_idx" ON "revenuecat_events" USING btree ("account_id","processed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "v2_gem_ledger_reason_ref_uniq" ON "v2_gem_ledger" USING btree ("reason","ref") WHERE "v2_gem_ledger"."ref" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_gem_ledger" ADD CONSTRAINT "v2_gem_ledger_balance" CHECK ("v2_gem_ledger"."balance" >= 0 OR "v2_gem_ledger"."delta" > 0 OR "v2_gem_ledger"."reason" IN ('IAP_REFUND', 'POLAR_REFUND', 'SHOPIER_REFUND'));