ALTER TYPE "public"."notification_kind" ADD VALUE 'battle_share';--> statement-breakpoint
CREATE TABLE "v2_battle_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"week" integer NOT NULL,
	"post_id" text NOT NULL,
	"author" text,
	"state" text DEFAULT 'WAITING' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"look_at" timestamp with time zone NOT NULL,
	"misses" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone,
	"seen_at" timestamp with time zone,
	CONSTRAINT "v2_battle_shares_state" CHECK ("v2_battle_shares"."state" in ('WAITING','PAID','GONE') and ("v2_battle_shares"."state" = 'WAITING') = ("v2_battle_shares"."settled_at" is null))
);
--> statement-breakpoint
ALTER TABLE "v2_battle_shares" ADD CONSTRAINT "v2_battle_shares_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "v2_battle_shares_post_uniq" ON "v2_battle_shares" USING btree ("post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "v2_battle_shares_week_uniq" ON "v2_battle_shares" USING btree ("account_id","week") WHERE "v2_battle_shares"."state" <> 'GONE';--> statement-breakpoint
CREATE UNIQUE INDEX "v2_battle_shares_author_uniq" ON "v2_battle_shares" USING btree ("author","week") WHERE "v2_battle_shares"."state" <> 'GONE';--> statement-breakpoint
CREATE INDEX "v2_battle_shares_look_idx" ON "v2_battle_shares" USING btree ("look_at") WHERE "v2_battle_shares"."state" = 'WAITING';