-- What was paid, for a payment converted from a currency Pocketbook does not
-- track. Existing rows have none.

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "originalAmount" DECIMAL(14,2),
ADD COLUMN     "originalCurrency" CHAR(3);
