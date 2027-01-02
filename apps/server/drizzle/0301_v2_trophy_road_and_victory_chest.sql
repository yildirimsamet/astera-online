CREATE TABLE "v2_trophy_road_claims" (
	"account_id" uuid NOT NULL,
	"stop" integer NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL,
	"reward" jsonb NOT NULL,
	CONSTRAINT "v2_trophy_road_claims_pk" PRIMARY KEY("account_id","stop")
);
--> statement-breakpoint
CREATE TABLE "v2_victory_chest_claims" (
	"account_id" uuid NOT NULL,
	"day" text NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL,
	"ad_claimed_at" timestamp with time zone,
	"reward" jsonb NOT NULL,
	CONSTRAINT "v2_victory_chest_claims_pk" PRIMARY KEY("account_id","day")
);
--> statement-breakpoint
ALTER TABLE "v2_bases" ADD COLUMN "peak_trophies" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "v2_bases" SET "peak_trophies" = GREATEST("peak_trophies", "trophies");--> statement-breakpoint
ALTER TABLE "v2_bases" ADD COLUMN "victory_chest_pity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_trophy_road_claims" ADD CONSTRAINT "v2_trophy_road_claims_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_victory_chest_claims" ADD CONSTRAINT "v2_victory_chest_claims_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_bases" ADD CONSTRAINT "v2_bases_peak_trophies" CHECK ("v2_bases"."peak_trophies" >= 0);--> statement-breakpoint
ALTER TABLE "v2_bases" ADD CONSTRAINT "v2_bases_victory_chest_pity" CHECK ("v2_bases"."victory_chest_pity" >= 0);