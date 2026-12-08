-- Friend groups and their game nights (once or repeating), with each member's answer for the next night.
CREATE TABLE "FriendGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "roomCode" TEXT,
    "roomOpenedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FriendGroup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FriendGroup_inviteCode_key" ON "FriendGroup"("inviteCode");

CREATE TABLE "FriendGroupMember" (
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FriendGroupMember_pkey" PRIMARY KEY ("groupId","userId")
);
CREATE INDEX "FriendGroupMember_userId_idx" ON "FriendGroupMember"("userId");

CREATE TABLE "GameNight" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    "repeat" TEXT NOT NULL DEFAULT 'none',
    "note" TEXT NOT NULL DEFAULT '',
    "deckSlug" TEXT,
    "format" TEXT,
    "roomCode" TEXT,
    "roomOpenedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GameNight_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GameNight_groupId_idx" ON "GameNight"("groupId");

CREATE TABLE "GameNightRsvp" (
    "nightId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "forStart" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GameNightRsvp_pkey" PRIMARY KEY ("nightId","userId")
);

ALTER TABLE "FriendGroupMember" ADD CONSTRAINT "FriendGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FriendGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FriendGroupMember" ADD CONSTRAINT "FriendGroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GameNight" ADD CONSTRAINT "GameNight_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FriendGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GameNightRsvp" ADD CONSTRAINT "GameNightRsvp_nightId_fkey" FOREIGN KEY ("nightId") REFERENCES "GameNight"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GameNightRsvp" ADD CONSTRAINT "GameNightRsvp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
