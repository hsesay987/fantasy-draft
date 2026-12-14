-- AI question check on community games
ALTER TABLE "CustomGame" ADD COLUMN "aiFlags" JSONB;
ALTER TABLE "CustomGame" ADD COLUMN "aiFlagCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CustomGame" ADD COLUMN "aiCheckedAt" TIMESTAMP(3);
