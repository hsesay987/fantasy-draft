// Postgres storage for friends. The rules live in friends.service.ts.
import prisma from "../lib/prisma";
import type { FriendRow, FriendStore, Player } from "./friends.service";
import { prismaGroupStore } from "./groups.store";

const rowOf = (r: { id: string; fromId: string; toId: string; status: string; createdAt: Date; acceptedAt: Date | null }): FriendRow =>
  ({ id: r.id, fromId: r.fromId, toId: r.toId, status: r.status === "accepted" ? "accepted" : "pending", createdAt: r.createdAt, acceptedAt: r.acceptedAt });
const playerOf = (u: { id: string; username: string | null; bannedAt: Date | null }): Player => ({ id: u.id, username: u.bannedAt ? null : u.username });
const who = { select: { id: true, username: true, bannedAt: true } } as const;

export const prismaFriendStore: FriendStore = {
  byUsername: async (key) => {
    const u = await prisma.user.findUnique({ where: { usernameKey: key }, select: who.select });
    return u && !u.bannedAt && u.username ? playerOf(u) : null;
  },
  player: async (id) => {
    const u = await prisma.user.findUnique({ where: { id }, select: who.select });
    return u ? playerOf(u) : null;
  },
  of: async (userId) => {
    const rows = await prisma.friendship.findMany({ where: { OR: [{ fromId: userId }, { toId: userId }] }, orderBy: { createdAt: "desc" }, include: { from: who, to: who } });
    return rows.map((r) => ({ ...rowOf(r), other: playerOf(r.fromId === userId ? r.to : r.from) }));
  },
  between: async (a, b) => {
    const r = await prisma.friendship.findFirst({ where: { OR: [{ fromId: a, toId: b }, { fromId: b, toId: a }] } });
    return r ? rowOf(r) : null;
  },
  get: async (id) => {
    const r = await prisma.friendship.findUnique({ where: { id } });
    return r ? rowOf(r) : null;
  },
  create: async (fromId, toId) => rowOf(await prisma.friendship.create({ data: { fromId, toId } })),
  accept: async (id, at) => {
    await prisma.friendship.updateMany({ where: { id }, data: { status: "accepted", acceptedAt: at } });
  },
  remove: async (id) => {
    await prisma.friendship.deleteMany({ where: { id } });
  },
  stats: prismaGroupStore.stats,
  dailies: prismaGroupStore.dailies,
};
