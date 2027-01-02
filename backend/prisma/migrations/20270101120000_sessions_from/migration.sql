-- Sign-in tokens made before this moment no longer work. Set when a password changes.
ALTER TABLE "User" ADD COLUMN "sessionsFrom" TIMESTAMP(3);
