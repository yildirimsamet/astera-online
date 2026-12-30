CREATE TABLE "v2_lesson_passes" (
	"account_id" uuid NOT NULL,
	"lesson" text NOT NULL,
	"passed_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	CONSTRAINT "v2_lesson_passes_account_id_lesson_pk" PRIMARY KEY("account_id","lesson")
);
--> statement-breakpoint
ALTER TABLE "v2_lesson_passes" ADD CONSTRAINT "v2_lesson_passes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;