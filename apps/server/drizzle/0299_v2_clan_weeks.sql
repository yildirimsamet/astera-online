CREATE TABLE "v2_clan_week_claims" (
	"account_id" uuid NOT NULL,
	"week" integer NOT NULL,
	"step" integer NOT NULL,
	"alloy" integer NOT NULL,
	"crystal" integer NOT NULL,
	"gems" integer NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "v2_clan_week_claims_pk" PRIMARY KEY("account_id","week","step"),
	CONSTRAINT "v2_clan_week_claims_step" CHECK ("v2_clan_week_claims"."step" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "v2_clan_weeks" (
	"clan_id" uuid NOT NULL,
	"week" integer NOT NULL,
	"members" integer NOT NULL,
	"target" integer NOT NULL,
	"steps" integer DEFAULT 0 NOT NULL,
	"level" integer,
	"leveled_at" timestamp with time zone,
	"opened_at" timestamp with time zone NOT NULL,
	CONSTRAINT "v2_clan_weeks_pk" PRIMARY KEY("clan_id","week"),
	CONSTRAINT "v2_clan_weeks_range" CHECK ("v2_clan_weeks"."week" >= 1 and "v2_clan_weeks"."members" >= 0 and "v2_clan_weeks"."target" >= 4 and "v2_clan_weeks"."steps" between 0 and 4),
	CONSTRAINT "v2_clan_weeks_level" CHECK (("v2_clan_weeks"."level" is null) = ("v2_clan_weeks"."leveled_at" is null) and ("v2_clan_weeks"."level" is null or ("v2_clan_weeks"."steps" = 4 and "v2_clan_weeks"."level" between 2 and 10)))
);
--> statement-breakpoint
ALTER TABLE "v2_clan_week_claims" ADD CONSTRAINT "v2_clan_week_claims_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_clan_weeks" ADD CONSTRAINT "v2_clan_weeks_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE cascade ON UPDATE no action;