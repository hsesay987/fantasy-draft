-- Community rankings: lists, their entries, signed-in players' votes, and reports. Additive only.
-- CreateTable
CREATE TABLE "RankList" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "topicId" TEXT,
    "authorId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "reports" INTEGER NOT NULL DEFAULT 0,
    "votes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "RankList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RankEntry" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "topicId" TEXT,
    "entitySlug" TEXT,
    "imageQuery" TEXT,
    "ups" INTEGER NOT NULL DEFAULT 0,
    "downs" INTEGER NOT NULL DEFAULT 0,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RankEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RankVote" (
    "entryId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RankVote_pkey" PRIMARY KEY ("entryId","userId")
);

-- CreateTable
CREATE TABLE "RankListReport" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RankListReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RankList_slug_key" ON "RankList"("slug");
CREATE INDEX "RankList_kind_status_publishedAt_idx" ON "RankList"("kind", "status", "publishedAt");
CREATE INDEX "RankList_authorId_updatedAt_idx" ON "RankList"("authorId", "updatedAt");
CREATE UNIQUE INDEX "RankEntry_listId_key_key" ON "RankEntry"("listId", "key");
CREATE INDEX "RankEntry_listId_hidden_score_idx" ON "RankEntry"("listId", "hidden", "score");
CREATE INDEX "RankVote_userId_idx" ON "RankVote"("userId");
CREATE UNIQUE INDEX "RankListReport_listId_userId_key" ON "RankListReport"("listId", "userId");

-- AddForeignKey
ALTER TABLE "RankList" ADD CONSTRAINT "RankList_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RankEntry" ADD CONSTRAINT "RankEntry_listId_fkey" FOREIGN KEY ("listId") REFERENCES "RankList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RankVote" ADD CONSTRAINT "RankVote_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "RankEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RankVote" ADD CONSTRAINT "RankVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RankListReport" ADD CONSTRAINT "RankListReport_listId_fkey" FOREIGN KEY ("listId") REFERENCES "RankList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
