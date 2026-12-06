-- CreateTable
CREATE TABLE "RoomReport" (
    "id" TEXT NOT NULL,
    "roomCode" TEXT NOT NULL,
    "roomTitle" TEXT,
    "targetName" TEXT,
    "targetUserId" TEXT,
    "reporterName" TEXT NOT NULL,
    "reporterUserId" TEXT,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "RoomReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoomReport_resolvedAt_createdAt_idx" ON "RoomReport"("resolvedAt", "createdAt");
