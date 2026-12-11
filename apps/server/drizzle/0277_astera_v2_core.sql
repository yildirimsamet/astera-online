CREATE TABLE "v2_bases" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"doc" jsonb NOT NULL,
	"km" integer DEFAULT 1 NOT NULL,
	"trophies" integer DEFAULT 0 NOT NULL,
	"shield_until" timestamp with time zone,
	"guard_until" timestamp with time zone,
	"sector_x" integer NOT NULL,
	"sector_y" integer NOT NULL,
	"under_attack_raid_id" uuid,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "v2_bases_km" CHECK ("v2_bases"."km" between 1 and 10),
	CONSTRAINT "v2_bases_trophies" CHECK ("v2_bases"."trophies" >= 0),
	CONSTRAINT "v2_bases_sector" CHECK ("v2_bases"."sector_x" between 0 and 7 and "v2_bases"."sector_y" between 0 and 7)
);
--> statement-breakpoint
CREATE TABLE "v2_gem_ledger" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"delta" integer NOT NULL,
	"balance" integer NOT NULL,
	"reason" text NOT NULL,
	"ref" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "v2_gem_ledger_balance" CHECK ("v2_gem_ledger"."balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "v2_raids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"engine_version" text DEFAULT 'v2.1' NOT NULL,
	"attacker_account_id" uuid NOT NULL,
	"defender_account_id" uuid NOT NULL,
	"status" text NOT NULL,
	"flight_sec" integer NOT NULL,
	"seed" integer NOT NULL,
	"fleet" jsonb NOT NULL,
	"launched_at" timestamp with time zone NOT NULL,
	"arrives_at" timestamp with time zone NOT NULL,
	"orbit_expires_at" timestamp with time zone,
	"scouted_at" timestamp with time zone,
	"committed_at" timestamp with time zone,
	"ttl_at" timestamp with time zone,
	"last_heartbeat_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"return_arrives_at" timestamp with time zone,
	"snapshot" jsonb,
	"commands" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "v2_raids_status" CHECK ("v2_raids"."status" in ('IN_FLIGHT','ORBIT_READY','SCOUTING','ACTIVE','RESOLVED','RETURNING','COMPLETED','ABORTED')),
	CONSTRAINT "v2_raids_flight" CHECK ("v2_raids"."flight_sec" in (60, 180, 300))
);
--> statement-breakpoint
ALTER TABLE "v2_bases" ADD CONSTRAINT "v2_bases_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_gem_ledger" ADD CONSTRAINT "v2_gem_ledger_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_raids" ADD CONSTRAINT "v2_raids_attacker_account_id_accounts_id_fk" FOREIGN KEY ("attacker_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_raids" ADD CONSTRAINT "v2_raids_defender_account_id_accounts_id_fk" FOREIGN KEY ("defender_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "v2_bases_trophies_idx" ON "v2_bases" USING btree ("trophies");--> statement-breakpoint
CREATE INDEX "v2_bases_sector_idx" ON "v2_bases" USING btree ("sector_x","sector_y");--> statement-breakpoint
CREATE INDEX "v2_gem_ledger_account_idx" ON "v2_gem_ledger" USING btree ("account_id","at");--> statement-breakpoint
CREATE INDEX "v2_raids_attacker_idx" ON "v2_raids" USING btree ("attacker_account_id","status");--> statement-breakpoint
CREATE INDEX "v2_raids_defender_idx" ON "v2_raids" USING btree ("defender_account_id","status");--> statement-breakpoint
CREATE INDEX "v2_raids_due_idx" ON "v2_raids" USING btree ("status","arrives_at");