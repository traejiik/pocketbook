-- Plan 07: transactions logged from iOS Shortcuts. `clientId` makes a retried
-- request idempotent, `source` records the writer, and `needsReview` marks rows
-- filed on a guess. Existing rows become APP and need no review.

-- CreateEnum
CREATE TYPE "TransactionSource" AS ENUM ('APP', 'IMPORT', 'RECURRING', 'SHORTCUT', 'WALLET');

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "needsReview" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "source" "TransactionSource" NOT NULL DEFAULT 'APP';

-- CreateTable
CREATE TABLE "ApiToken" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "scopes" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ApiToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_clientId_key" ON "Transaction"("clientId");

-- CreateIndex
CREATE INDEX "Transaction_needsReview_idx" ON "Transaction"("needsReview");

-- CreateIndex
CREATE UNIQUE INDEX "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash");
