-- Plan 03: auto-file rules. A rule matches a normalised merchant and files the
-- transaction under its category; it has no kind of its own and follows the
-- category's, so it is deleted with the category.

-- CreateEnum
CREATE TYPE "CategoryRuleMatch" AS ENUM ('EXACT', 'STARTS', 'CONTAINS');

-- CreateTable
CREATE TABLE "CategoryRule" (
    "id" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "match" "CategoryRuleMatch" NOT NULL DEFAULT 'CONTAINS',
    "categoryId" TEXT NOT NULL,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "lastMatchedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CategoryRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CategoryRule_categoryId_idx" ON "CategoryRule"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "CategoryRule_categoryId_match_pattern_key" ON "CategoryRule"("categoryId", "match", "pattern");

-- AddForeignKey
ALTER TABLE "CategoryRule" ADD CONSTRAINT "CategoryRule_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
