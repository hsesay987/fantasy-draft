-- "Add to the game": an admin puts a community deck into the game's own lists as a "Community pick".
ALTER TABLE "CustomGame" ADD COLUMN "featuredAt" TIMESTAMP(3);
CREATE INDEX "CustomGame_status_featuredAt_idx" ON "CustomGame"("status", "featuredAt");
