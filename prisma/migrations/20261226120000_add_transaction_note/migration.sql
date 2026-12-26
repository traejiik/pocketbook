-- An optional free-text note on a transaction. Existing rows have none.

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "note" TEXT;
