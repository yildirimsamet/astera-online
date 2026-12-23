ALTER TABLE "v2_gem_ledger" ADD COLUMN "seen_at" timestamp with time zone;--> statement-breakpoint
-- Packs sold before the celebration shipped are not celebrated late: their buyers have long been spending the gems.
UPDATE "v2_gem_ledger" SET "seen_at" = "at" WHERE "reason" IN ('IAP_REVENUECAT', 'POLAR', 'SHOPIER');--> statement-breakpoint
CREATE INDEX "v2_gem_ledger_unseen_idx" ON "v2_gem_ledger" USING btree ("account_id") WHERE "v2_gem_ledger"."seen_at" IS NULL AND "v2_gem_ledger"."reason" IN ('IAP_REVENUECAT', 'POLAR', 'SHOPIER');