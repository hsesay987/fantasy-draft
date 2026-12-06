// Postgres storage for admin roles (see adminUsers.service.ts for the rules).
import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma";
import { wilson } from "../shared/topicDraft/rankings";
import type { Action, AdminStore } from "./adminUsers.service";

const pick = { id: true, email: true, name: true, isAdmin: true, isOwner: true, bannedAt: true, banReason: true } as const;

export const prismaAdminStore: AdminStore = {
  users: async (q, skip, take) => {
    const where = q ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { name: { contains: q, mode: "insensitive" as const } }, { username: { contains: q, mode: "insensitive" as const } }] } : {};
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where, orderBy: { createdAt: "desc" }, skip, take,
        select: { ...pick, username: true, createdAt: true, emailVerified: true, subscriptionTier: true, googleId: true, _count: { select: { customGames: true, rankLists: true } } },
      }),
      prisma.user.count({ where }),
    ]);
    return { total, users: rows.map(({ googleId, _count, ...u }) => ({ ...u, google: !!googleId, games: _count.customGames, lists: _count.rankLists })) };
  },
  byId: (id) => prisma.user.findUnique({ where: { id }, select: pick }),
  byEmail: (email) => prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: pick }),
  staff: () => prisma.user.findMany({ where: { OR: [{ isAdmin: true }, { isOwner: true }] }, select: pick, orderBy: [{ isOwner: "desc" }, { name: "asc" }] }),
  setRoles: async (id, roles) => { await prisma.user.update({ where: { id }, data: roles }); },
  ban: (id, reason) =>
    prisma.$transaction(async (tx) => {
      const games = await tx.customGame.findMany({ where: { authorId: id, status: "published" }, select: { id: true } });
      const lists = await tx.rankList.findMany({ where: { authorId: id, status: "published" }, select: { id: true } });
      await tx.customGame.updateMany({ where: { id: { in: games.map((g) => g.id) } }, data: { status: "hidden", featuredAt: null } });
      await tx.rankList.updateMany({ where: { id: { in: lists.map((l) => l.id) } }, data: { status: "hidden" } });
      await tx.user.update({ where: { id }, data: { bannedAt: new Date(), banReason: reason, banHidden: { games: games.map((g) => g.id), lists: lists.map((l) => l.id) } } });
    }).then(() => undefined),
  unban: (id) =>
    prisma.$transaction(async (tx) => {
      const u = await tx.user.findUniqueOrThrow({ where: { id }, select: { banHidden: true } });
      const hidden = (u.banHidden ?? {}) as { games?: string[]; lists?: string[] };
      // Only what the ban hid and is still hidden; anything an admin removed meanwhile stays removed.
      await tx.customGame.updateMany({ where: { id: { in: hidden.games ?? [] }, status: "hidden" }, data: { status: "published" } });
      await tx.rankList.updateMany({ where: { id: { in: hidden.lists ?? [] }, status: "hidden" }, data: { status: "published" } });
      await tx.user.update({ where: { id }, data: { bannedAt: null, banReason: null, banHidden: Prisma.DbNull } });
    }).then(() => undefined),
  erase: (id) =>
    prisma.$transaction(async (tx) => {
      // Their thumbs on other people's work go, and those totals are recounted.
      const votes = await tx.rankVote.findMany({ where: { userId: id }, select: { entryId: true } });
      const ratings = await tx.customGameRating.findMany({ where: { voter: id }, select: { gameId: true } });
      await tx.rankVote.deleteMany({ where: { userId: id } });
      await tx.customGameRating.deleteMany({ where: { voter: id } });
      for (const { entryId } of votes) {
        const [ups, downs] = await Promise.all([tx.rankVote.count({ where: { entryId, value: 1 } }), tx.rankVote.count({ where: { entryId, value: -1 } })]);
        const e = await tx.rankEntry.update({ where: { id: entryId }, data: { ups, downs, score: wilson(ups, downs) } });
        await tx.rankList.update({ where: { id: e.listId }, data: { votes: { decrement: 1 } } });
      }
      for (const { gameId } of ratings) {
        const [likes, dislikes] = await Promise.all([tx.customGameRating.count({ where: { gameId, value: 1 } }), tx.customGameRating.count({ where: { gameId, value: -1 } })]);
        await tx.customGame.update({ where: { id: gameId }, data: { likes, dislikes } });
      }
      // What they made (entries, votes, ratings and reports on it go with it).
      await tx.customGame.deleteMany({ where: { authorId: id } });
      await tx.rankList.deleteMany({ where: { authorId: id } });
      await tx.rankListReport.deleteMany({ where: { userId: id } });
      await tx.customGameReport.deleteMany({ where: { reporter: id } });
      await tx.draftStyle.deleteMany({ where: { ownerId: id } });
      // Rooms they hosted, and their seats in any room.
      const rooms = await tx.room.findMany({ where: { hostId: id }, select: { id: true } });
      await tx.roomParticipant.deleteMany({ where: { OR: [{ userId: id }, { roomId: { in: rooms.map((r) => r.id) } }] } });
      await tx.room.deleteMany({ where: { hostId: id } });
      await tx.gameResult.deleteMany({ where: { userId: id } });
      await tx.verificationToken.deleteMany({ where: { userId: id } });
      await tx.passwordResetToken.deleteMany({ where: { userId: id } });
      // Kept but no longer theirs: drafts (game records), payments, ads, feedback and card reports.
      await tx.draft.updateMany({ where: { ownerId: id }, data: { ownerId: null } });
      await tx.revenueEvent.updateMany({ where: { userId: id }, data: { userId: null } });
      await tx.communityAd.updateMany({ where: { submittedById: id }, data: { submittedById: null } });
      await tx.feedback.updateMany({ where: { userId: id }, data: { userId: null } });
      await tx.topPicCardReport.updateMany({ where: { userId: id }, data: { userId: null } });
      await tx.user.delete({ where: { id } });
    }, { timeout: 30_000 }).then(() => undefined),
  owners: () => prisma.user.count({ where: { isOwner: true } }),
  log: async (c) => { await prisma.adminChange.create({ data: c }); },
  changes: async (take) => {
    const rows = await prisma.adminChange.findMany({ orderBy: { createdAt: "desc" }, take });
    const people = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.userId, r.byId]))] } }, select: { id: true, name: true, email: true } });
    const who = new Map(people.map((p) => [p.id, p]));
    return rows.map((r) => ({ userId: r.userId, byId: r.byId, action: r.action as Action, createdAt: r.createdAt, name: who.get(r.userId)?.name ?? null, email: who.get(r.userId)?.email ?? "", byName: who.get(r.byId)?.name ?? null }));
  },
};
