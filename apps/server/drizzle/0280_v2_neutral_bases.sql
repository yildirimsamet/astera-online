CREATE TABLE "v2_neutral_bases" (
	"planet_id" uuid PRIMARY KEY NOT NULL,
	"rest_until" timestamp with time zone,
	"under_attack_raid_id" uuid,
	"raids_won" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "v2_neutral_bases_raids_won" CHECK ("v2_neutral_bases"."raids_won" >= 0)
);
--> statement-breakpoint
ALTER TABLE "v2_raids" ALTER COLUMN "defender_account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_neutral_bases" ADD CONSTRAINT "v2_neutral_bases_planet_id_planets_id_fk" FOREIGN KEY ("planet_id") REFERENCES "public"."planets"("id") ON DELETE cascade ON UPDATE no action;
