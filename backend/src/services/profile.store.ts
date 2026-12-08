// Postgres reads for public profiles (see profile.service.ts for what may be shown).
import prisma from "../lib/prisma";
import type { StatRow } from "./gameStats.service";
import type { ProfileStore } from "./profile.service";

export const prismaProfileStore: ProfileStore = {
  userByKey: (key) => prisma.user.findUnique({ where: { usernameKey: key }, select: { id: true, username: true, avatar: true, createdAt: true, bannedAt: true } }),
  stats: async (userId) => (await prisma.gameStat.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5000, select: { game: true, pool: true, result: true, score: true, createdAt: true } })) as StatRow[],
  creations: (authorId) => prisma.customGame.findMany({
    where: { authorId, status: "published", visibility: "public" }, orderBy: [{ plays: "desc" }, { publishedAt: "desc" }], take: 24,
    select: { slug: true, kind: true, title: true, plays: true, likes: true, mature: true },
  }),
};
