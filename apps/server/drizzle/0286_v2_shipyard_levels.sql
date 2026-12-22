-- The Shipyard levels that opened no ship are gone (owner 2026-12-22): old 1, 2, 5-10 are the new 1-8. A base on old 3 or 4
-- stands on 2, on old 11 or 12 on 8; what those levels cost goes back to its world. A build on its way to one of them
-- stops and its price comes back too; any other build runs on.
WITH "gone"("level", "price") AS (VALUES (3, 2500), (4, 5000), (11, 2600000), (12, 3700000)),
"moved" AS (
  SELECT "base"."account_id", "base"."planet_id",
         jsonb_agg(CASE WHEN "item"."b"->>'type' <> 'SHIPYARD' THEN "item"."b"
           WHEN "stopped"."yes" THEN jsonb_set("item"."b" - 'upgradeEndsAt', '{level}', to_jsonb("fall"."level"))
           ELSE jsonb_set("item"."b", '{level}', to_jsonb("fall"."level")) END ORDER BY "item"."at") AS "buildings",
         sum(CASE WHEN "item"."b"->>'type' = 'SHIPYARD' THEN "fall"."paid" ELSE 0 END) AS "refund"
    FROM "v2_bases" AS "base"
    CROSS JOIN LATERAL jsonb_array_elements("base"."doc"->'econ'->'buildings') WITH ORDINALITY AS "item"("b", "at")
    CROSS JOIN LATERAL (
      SELECT ("item"."b" ? 'upgradeEndsAt') AND EXISTS (SELECT 1 FROM "gone" WHERE "gone"."level" = ("item"."b"->>'level')::int + 1) AS "yes"
    ) AS "stopped"
    CROSS JOIN LATERAL (
      SELECT (("item"."b"->>'level')::int - count(*) FILTER (WHERE "gone"."level" <= ("item"."b"->>'level')::int))::int AS "level",
             coalesce(sum("gone"."price") FILTER (WHERE "gone"."level" <= ("item"."b"->>'level')::int
               OR ("stopped"."yes" AND "gone"."level" = ("item"."b"->>'level')::int + 1)), 0) AS "paid"
        FROM "gone"
    ) AS "fall"
   GROUP BY "base"."account_id", "base"."planet_id"
  HAVING bool_or("item"."b"->>'type' = 'SHIPYARD')
),
"paid" AS (
  UPDATE "planets" SET "crystal" = "planets"."crystal" + "moved"."refund"
    FROM "moved" WHERE "planets"."id" = "moved"."planet_id" AND "moved"."refund" > 0
)
UPDATE "v2_bases" SET "doc" = jsonb_set("v2_bases"."doc", '{econ,buildings}', "moved"."buildings"), "version" = "v2_bases"."version" + 1
  FROM "moved" WHERE "v2_bases"."account_id" = "moved"."account_id";
