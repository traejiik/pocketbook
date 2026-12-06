-- One insight per month. Writers used to create the new note and then delete the
-- month's other rows, so two generations finishing together could each delete the
-- other's note. Keep the newest row per month (ties broken by id), then let the
-- database enforce the invariant the writers now upsert against.
DELETE FROM "AiInsight" a
USING "AiInsight" b
WHERE a."monthCovered" = b."monthCovered"
  AND (a."generatedAt" < b."generatedAt"
    OR (a."generatedAt" = b."generatedAt" AND a."id" < b."id"));

DROP INDEX "AiInsight_monthCovered_idx";

CREATE UNIQUE INDEX "AiInsight_monthCovered_key" ON "AiInsight"("monthCovered");
