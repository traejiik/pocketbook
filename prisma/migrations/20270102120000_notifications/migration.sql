-- What the bell keeps for 90 days. A daily job deletes older rows.
CREATE TYPE "NotificationKind" AS ENUM ('ADDED', 'DONE', 'QUESTION', 'ERROR');

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "place" TEXT,
    "amount" DECIMAL(14,2),
    "currency" CHAR(3),
    "type" "TransactionType",
    "categoryName" TEXT,
    "categoryColor" TEXT,
    "askCategoryId" TEXT,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Notification_read_createdAt_idx" ON "Notification"("read", "createdAt");

-- Deleting a category deletes the question about it.
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_askCategoryId_fkey" FOREIGN KEY ("askCategoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
