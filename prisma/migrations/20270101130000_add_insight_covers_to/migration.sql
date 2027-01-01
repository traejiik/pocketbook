-- Several notes a month: a note is now identified by the last day it covers, and the
-- facts its cards show are saved with it.
ALTER TABLE "AiInsight" ADD COLUMN "coversTo" DATE, ADD COLUMN "facts" JSONB;

-- A note written during its month covered it up to that day. One written later covered
-- all of it. There is one note per month until now, so no two can land on the same day.
UPDATE "AiInsight" SET "coversTo" = GREATEST(
  to_date("monthCovered", 'YYYY-MM'),
  LEAST("generatedAt"::date, (to_date("monthCovered", 'YYYY-MM') + INTERVAL '1 month - 1 day')::date)
);

ALTER TABLE "AiInsight" ALTER COLUMN "coversTo" SET NOT NULL;

DROP INDEX "AiInsight_monthCovered_key";
CREATE UNIQUE INDEX "AiInsight_coversTo_key" ON "AiInsight"("coversTo");
CREATE INDEX "AiInsight_monthCovered_idx" ON "AiInsight"("monthCovered");
