-- Per-category switch for total savings, so a savings pot can be a jar: its
-- deposits leave the running balance without counting as savings.
-- Defaults to true, so every existing pot and total is unchanged. Savings are
-- derived from transactions on read, so toggling re-computes every past month.
ALTER TABLE "Category" ADD COLUMN "includeInSavings" BOOLEAN NOT NULL DEFAULT true;
