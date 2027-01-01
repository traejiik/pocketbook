-- Whether the sign-in page shows the owner's whole email. Off shows it as m•••@example.com.
ALTER TABLE "AppSettings" ADD COLUMN "showFullEmail" BOOLEAN NOT NULL DEFAULT false;
