-- Per-account game history and the account on daily results. Adds a table, a column and indexes; nothing is dropped.
ALTER TABLE "DailyResult" ADD COLUMN "userId" TEXT;
CREATE INDEX "DailyResult_userId_idx" ON "DailyResult"("userId");

CREATE TABLE "GameStat" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "pool" TEXT,
    "result" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GameStat_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GameStat_userId_game_idx" ON "GameStat"("userId", "game");
CREATE INDEX "GameStat_userId_createdAt_idx" ON "GameStat"("userId", "createdAt");
