-- How many insights are written each month on their own, in place of an on/off switch.
-- Switched on becomes the three check-ins (the 10th, the 20th and the last day).
ALTER TABLE "AppSettings" ADD COLUMN "insightsPerMonth" INTEGER NOT NULL DEFAULT 3;
UPDATE "AppSettings" SET "insightsPerMonth" = 0 WHERE NOT "autoInsightsMonthly";
ALTER TABLE "AppSettings" DROP COLUMN "autoInsightsMonthly";
