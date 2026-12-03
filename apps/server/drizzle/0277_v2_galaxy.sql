CREATE TABLE "v2_probes" (
	"account_id" uuid NOT NULL,
	"target_account_id" uuid NOT NULL,
	"launched_at" timestamp with time zone NOT NULL,
	"arrives_at" timestamp with time zone NOT NULL,
	"flying" boolean DEFAULT true NOT NULL,
	"report" jsonb,
	"reported_at" timestamp with time zone,
	CONSTRAINT "v2_probes_account_id_target_account_id_pk" PRIMARY KEY("account_id","target_account_id")
);
--> statement-breakpoint
DROP INDEX "v2_bases_sector_idx";--> statement-breakpoint
ALTER TABLE "v2_bases" ADD COLUMN "galaxy" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_probes" ADD CONSTRAINT "v2_probes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_probes" ADD CONSTRAINT "v2_probes_target_account_id_accounts_id_fk" FOREIGN KEY ("target_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "v2_probes_due_idx" ON "v2_probes" USING btree ("arrives_at") WHERE "v2_probes"."flying";--> statement-breakpoint
CREATE INDEX "v2_bases_sector_idx" ON "v2_bases" USING btree ("galaxy","sector_x","sector_y");--> statement-breakpoint
ALTER TABLE "v2_bases" ADD CONSTRAINT "v2_bases_galaxy" CHECK ("v2_bases"."galaxy" >= 1);