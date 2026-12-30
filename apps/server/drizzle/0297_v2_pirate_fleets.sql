ALTER TYPE "public"."planet_kind" ADD VALUE 'PIRATE';--> statement-breakpoint
CREATE TABLE "v2_pirate_fleets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" serial NOT NULL,
	"season_id" uuid NOT NULL,
	"strength" text NOT NULL,
	"seed" integer NOT NULL,
	"status" text DEFAULT 'COMING' NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"leaves_at" timestamp with time zone,
	"planet_id" uuid,
	"ships" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "v2_pirate_fleets_planet_id_unique" UNIQUE("planet_id"),
	CONSTRAINT "v2_pirate_fleets_strength" CHECK ("v2_pirate_fleets"."strength" in ('SMALL','MEDIUM','LARGE')),
	CONSTRAINT "v2_pirate_fleets_status" CHECK ("v2_pirate_fleets"."status" in ('COMING','HERE','BEATEN','GONE')),
	CONSTRAINT "v2_pirate_fleets_place" CHECK (("v2_pirate_fleets"."status" = 'COMING') = ("v2_pirate_fleets"."planet_id" is null) and ("v2_pirate_fleets"."status" = 'COMING') = ("v2_pirate_fleets"."leaves_at" is null))
);
--> statement-breakpoint
ALTER TABLE "planets" DROP CONSTRAINT "planets_controller_kind_check";--> statement-breakpoint
ALTER TABLE "v2_pirate_fleets" ADD CONSTRAINT "v2_pirate_fleets_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_pirate_fleets" ADD CONSTRAINT "v2_pirate_fleets_planet_id_planets_id_fk" FOREIGN KEY ("planet_id") REFERENCES "public"."planets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "v2_pirate_fleets_one_each" ON "v2_pirate_fleets" USING btree ("season_id","strength") WHERE "v2_pirate_fleets"."status" in ('COMING','HERE');--> statement-breakpoint
ALTER TABLE "planets" ADD CONSTRAINT "planets_controller_kind_check" CHECK (("planets"."kind" IN ('CAPITAL', 'COLONY')) = ("planets"."player_id" IS NOT NULL));