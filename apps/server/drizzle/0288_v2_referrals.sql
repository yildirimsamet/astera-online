CREATE TABLE "account_traces" (
	"account_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "account_traces_account_id_kind_key_pk" PRIMARY KEY("account_id","kind","key")
);
--> statement-breakpoint
CREATE TABLE "referral_codes" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "referral_codes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inviter_id" uuid,
	"friend_id" uuid,
	"state" text DEFAULT 'STEPS' NOT NULL,
	"verdict" text,
	"mail_key" text,
	"play_days" integer DEFAULT 1 NOT NULL,
	"last_play_day" date NOT NULL,
	"tier" integer,
	"inviter_claimed_at" timestamp with time zone,
	"friend_claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "referrals_mail_key_unique" UNIQUE("mail_key"),
	CONSTRAINT "referrals_state" CHECK ("referrals"."state" in ('STEPS', 'REVIEW', 'READY', 'REFUSED')),
	CONSTRAINT "referrals_tier" CHECK ("referrals"."tier" between 1 and 3 and ("referrals"."tier" is null) = ("referrals"."inviter_claimed_at" is null))
);
--> statement-breakpoint
ALTER TABLE "account_traces" ADD CONSTRAINT "account_traces_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_inviter_id_accounts_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_friend_id_accounts_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_traces_key_idx" ON "account_traces" USING btree ("kind","key");--> statement-breakpoint
CREATE INDEX "account_traces_seen_idx" ON "account_traces" USING btree ("seen_at");--> statement-breakpoint
CREATE UNIQUE INDEX "referrals_friend_uniq" ON "referrals" USING btree ("friend_id");--> statement-breakpoint
CREATE UNIQUE INDEX "referrals_inviter_tier_uniq" ON "referrals" USING btree ("inviter_id","tier");