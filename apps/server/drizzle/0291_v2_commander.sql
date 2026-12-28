-- v2 Commander Ship: mission carriage & raid snapshot support (Faz 1.3).
-- Nullable jsonb columns keep every v1 mission and pre-Commander v2 raid intact.
ALTER TABLE "missions" ADD COLUMN "commander" jsonb;
ALTER TABLE "v2_raids" ADD COLUMN "commander" jsonb;
