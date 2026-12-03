ALTER TYPE "public"."event_kind" ADD VALUE 'base_due';--> statement-breakpoint
ALTER TABLE "v2_probes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "v2_probes" CASCADE;--> statement-breakpoint
ALTER TABLE "v2_bases" DROP CONSTRAINT "v2_bases_sector";--> statement-breakpoint
ALTER TABLE "v2_bases" DROP CONSTRAINT "v2_bases_galaxy";--> statement-breakpoint
ALTER TABLE "v2_raids" DROP CONSTRAINT "v2_raids_flight";--> statement-breakpoint
ALTER TABLE "v2_raids" DROP CONSTRAINT "v2_raids_status";--> statement-breakpoint
DROP INDEX "v2_bases_sector_idx";--> statement-breakpoint
DROP INDEX "v2_raids_due_idx";--> statement-breakpoint
ALTER TABLE "planets" ALTER COLUMN "alloy" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "planets" ALTER COLUMN "crystal" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "v2_raids" ALTER COLUMN "orbit_expires_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_bases" ADD COLUMN "planet_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_raids" ADD COLUMN "mission_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "v2_bases" ADD CONSTRAINT "v2_bases_planet_id_planets_id_fk" FOREIGN KEY ("planet_id") REFERENCES "public"."planets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_raids" ADD CONSTRAINT "v2_raids_mission_id_missions_id_fk" FOREIGN KEY ("mission_id") REFERENCES "public"."missions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "v2_raids_status_idx" ON "v2_raids" USING btree ("status");--> statement-breakpoint
ALTER TABLE "v2_bases" DROP COLUMN "galaxy";--> statement-breakpoint
ALTER TABLE "v2_bases" DROP COLUMN "sector_x";--> statement-breakpoint
ALTER TABLE "v2_bases" DROP COLUMN "sector_y";--> statement-breakpoint
ALTER TABLE "v2_raids" DROP COLUMN "flight_sec";--> statement-breakpoint
ALTER TABLE "v2_raids" DROP COLUMN "launched_at";--> statement-breakpoint
ALTER TABLE "v2_raids" DROP COLUMN "return_arrives_at";--> statement-breakpoint
ALTER TABLE "v2_bases" ADD CONSTRAINT "v2_bases_planet_id_unique" UNIQUE("planet_id");--> statement-breakpoint
ALTER TABLE "v2_raids" ADD CONSTRAINT "v2_raids_mission_id_unique" UNIQUE("mission_id");--> statement-breakpoint
ALTER TABLE "v2_raids" ADD CONSTRAINT "v2_raids_status" CHECK ("v2_raids"."status" in ('ORBIT_READY','SCOUTING','ACTIVE','RESOLVED','TURNED'));