CREATE TABLE "v2_clan_helps" (
	"helped_account_id" uuid NOT NULL,
	"building" text NOT NULL,
	"level" integer NOT NULL,
	"helper_account_id" uuid NOT NULL,
	"reduced_ms" integer NOT NULL,
	"helped_at" timestamp with time zone NOT NULL,
	CONSTRAINT "v2_clan_helps_pk" PRIMARY KEY("helped_account_id","building","level","helper_account_id"),
	CONSTRAINT "v2_clan_helps_reduced" CHECK ("v2_clan_helps"."reduced_ms" > 0)
);
--> statement-breakpoint
ALTER TABLE "v2_clan_helps" ADD CONSTRAINT "v2_clan_helps_helped_account_id_v2_bases_account_id_fk" FOREIGN KEY ("helped_account_id") REFERENCES "public"."v2_bases"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "v2_clan_helps" ADD CONSTRAINT "v2_clan_helps_helper_account_id_accounts_id_fk" FOREIGN KEY ("helper_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "v2_clan_helps_helper_idx" ON "v2_clan_helps" USING btree ("helper_account_id","helped_at");