-- The internal community tag on custom games.
ALTER TABLE "CustomGame" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'community';
