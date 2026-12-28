-- DropIndex
DROP INDEX "Room_isPublic_status_idx";

-- CreateIndex
CREATE INDEX "Room_isPublic_status_createdAt_idx" ON "Room"("isPublic", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Draft_createdAt_idx" ON "Draft"("createdAt");

-- CreateIndex
CREATE INDEX "CustomGame_status_visibility_likes_idx" ON "CustomGame"("status", "visibility", "likes");

-- CreateIndex
CREATE INDEX "RankList_kind_status_votes_idx" ON "RankList"("kind", "status", "votes");

