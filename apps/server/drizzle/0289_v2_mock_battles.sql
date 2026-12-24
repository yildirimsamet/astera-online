CREATE TABLE "v2_mock_battles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"account_id" uuid NOT NULL,
	"host_account_id" uuid,
	"week" integer,
	"attempt" integer,
	"status" text NOT NULL,
	"engine_version" text NOT NULL,
	"seed" integer NOT NULL,
	"fleet" jsonb NOT NULL,
	"capsules" jsonb NOT NULL,
	"snapshot" jsonb NOT NULL,
	"commands" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scouted_at" timestamp with time zone,
	"committed_at" timestamp with time zone,
	"ttl_at" timestamp with time zone,
	"last_heartbeat_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"stars" integer,
	"percent" integer,
	"ticks" integer,
	"result" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "v2_mock_battles_kind" CHECK ("v2_mock_battles"."kind" in ('CHALLENGE', 'FRIENDLY')),
	CONSTRAINT "v2_mock_battles_status" CHECK ("v2_mock_battles"."status" in ('SCOUTING', 'ACTIVE', 'DONE', 'DROPPED')),
	CONSTRAINT "v2_mock_battles_shape" CHECK (case when "v2_mock_battles"."kind" = 'CHALLENGE'
    then "v2_mock_battles"."week" is not null and "v2_mock_battles"."week" >= 1 and "v2_mock_battles"."attempt" is not null and "v2_mock_battles"."attempt" between 1 and 3 and "v2_mock_battles"."host_account_id" is null
    else "v2_mock_battles"."week" is null and "v2_mock_battles"."attempt" is null and "v2_mock_battles"."host_account_id" is not null and "v2_mock_battles"."host_account_id" <> "v2_mock_battles"."account_id" end),
	CONSTRAINT "v2_mock_battles_score" CHECK (case when "v2_mock_battles"."status" = 'DONE'
    then num_nonnulls("v2_mock_battles"."stars", "v2_mock_battles"."percent", "v2_mock_battles"."ticks", "v2_mock_battles"."result", "v2_mock_battles"."resolved_at") = 5
    else num_nonnulls("v2_mock_battles"."stars", "v2_mock_battles"."percent", "v2_mock_battles"."ticks", "v2_mock_battles"."result") = 0 end)
);
--> statement-breakpoint
ALTER TABLE "v2_mock_battles" ADD CONSTRAINT "v2_mock_battles_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_mock_battles" ADD CONSTRAINT "v2_mock_battles_host_account_id_accounts_id_fk" FOREIGN KEY ("host_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "v2_mock_battles_attempt_uniq" ON "v2_mock_battles" USING btree ("account_id","week","attempt") WHERE "v2_mock_battles"."kind" = 'CHALLENGE' and "v2_mock_battles"."status" <> 'DROPPED';--> statement-breakpoint
CREATE UNIQUE INDEX "v2_mock_battles_open_uniq" ON "v2_mock_battles" USING btree ("account_id") WHERE "v2_mock_battles"."status" in ('SCOUTING', 'ACTIVE');--> statement-breakpoint
CREATE INDEX "v2_mock_battles_rank_idx" ON "v2_mock_battles" USING btree ("week","account_id","stars" DESC NULLS FIRST,"percent" DESC NULLS FIRST,"ticks","resolved_at","id") WHERE "v2_mock_battles"."kind" = 'CHALLENGE' and "v2_mock_battles"."status" = 'DONE';--> statement-breakpoint
CREATE INDEX "v2_mock_battles_attacker_idx" ON "v2_mock_battles" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "v2_mock_battles_host_idx" ON "v2_mock_battles" USING btree ("host_account_id","resolved_at");--> statement-breakpoint
CREATE INDEX "v2_mock_battles_due_idx" ON "v2_mock_battles" USING btree ("created_at") WHERE "v2_mock_battles"."status" in ('SCOUTING', 'ACTIVE');--> statement-breakpoint
CREATE INDEX "v2_mock_battles_created_idx" ON "v2_mock_battles" USING btree ("created_at");