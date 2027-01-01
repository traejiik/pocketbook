-- The expense category whose rules Recurring groups as subscriptions. Null means not
-- chosen: the app then looks for one by name. Deleting the category empties it.
-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN     "subscriptionsCategoryId" TEXT;

-- AddForeignKey
ALTER TABLE "AppSettings" ADD CONSTRAINT "AppSettings_subscriptionsCategoryId_fkey" FOREIGN KEY ("subscriptionsCategoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

