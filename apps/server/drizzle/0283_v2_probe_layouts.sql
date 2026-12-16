CREATE TABLE "v2_probe_layouts" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"layout" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "v2_probe_layouts" ADD CONSTRAINT "v2_probe_layouts_report_id_probe_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."probe_reports"("id") ON DELETE cascade ON UPDATE no action;