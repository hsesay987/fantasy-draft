-- Admin review of community work: a mature label and when an admin last looked.
ALTER TABLE "CustomGame" ADD COLUMN "mature" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CustomGame" ADD COLUMN "matureSource" TEXT;
ALTER TABLE "CustomGame" ADD COLUMN "reviewedAt" TIMESTAMP(3);
CREATE INDEX "CustomGame_status_reviewedAt_idx" ON "CustomGame"("status", "reviewedAt");

ALTER TABLE "RankList" ADD COLUMN "mature" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RankList" ADD COLUMN "matureSource" TEXT;
ALTER TABLE "RankList" ADD COLUMN "reviewedAt" TIMESTAMP(3);
