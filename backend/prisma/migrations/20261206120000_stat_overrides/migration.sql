-- CreateTable
CREATE TABLE "StatOverride" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "stat" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "setById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StatOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StatChange" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "stat" TEXT NOT NULL,
    "from" INTEGER NOT NULL,
    "to" INTEGER,
    "byId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StatChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StatOverride_topicId_itemId_stat_key" ON "StatOverride"("topicId", "itemId", "stat");

-- CreateIndex
CREATE INDEX "StatChange_createdAt_idx" ON "StatChange"("createdAt");
