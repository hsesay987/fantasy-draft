-- Account icons and usage caps for free and Pro players. Adds a column and a table; nothing is dropped.
ALTER TABLE "User" ADD COLUMN "avatar" JSONB;

CREATE TABLE "UsageCounter" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UsageCounter_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UsageCounter_subject_kind_period_key" ON "UsageCounter"("subject", "kind", "period");
CREATE INDEX "UsageCounter_period_idx" ON "UsageCounter"("period");
