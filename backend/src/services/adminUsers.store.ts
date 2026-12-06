// Postgres storage for admin roles (see adminUsers.service.ts for the rules).
import prisma from "../lib/prisma";
import type { Action, AdminStore } from "./adminUsers.service";

const pick = { id: true, email: true, name: true, isAdmin: true, isOwner: true } as const;

export const prismaAdminStore: AdminStore = {
  users: async (q, skip, take) => {
    const where = q ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { name: { contains: q, mode: "insensitive" as const } }] } : {};
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where, orderBy: { createdAt: "desc" }, skip, take,
        select: { ...pick, createdAt: true, emailVerified: true, subscriptionTier: true, googleId: true, _count: { select: { customGames: true, rankLists: true } } },
      }),
      prisma.user.count({ where }),
    ]);
    return { total, users: rows.map(({ googleId, _count, ...u }) => ({ ...u, google: !!googleId, games: _count.customGames, lists: _count.rankLists })) };
  },
  byId: (id) => prisma.user.findUnique({ where: { id }, select: pick }),
  byEmail: (email) => prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: pick }),
  staff: () => prisma.user.findMany({ where: { OR: [{ isAdmin: true }, { isOwner: true }] }, select: pick, orderBy: [{ isOwner: "desc" }, { name: "asc" }] }),
  setRoles: async (id, roles) => { await prisma.user.update({ where: { id }, data: roles }); },
  owners: () => prisma.user.count({ where: { isOwner: true } }),
  log: async (c) => { await prisma.adminChange.create({ data: c }); },
  changes: async (take) => {
    const rows = await prisma.adminChange.findMany({ orderBy: { createdAt: "desc" }, take });
    const people = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.userId, r.byId]))] } }, select: { id: true, name: true, email: true } });
    const who = new Map(people.map((p) => [p.id, p]));
    return rows.map((r) => ({ userId: r.userId, byId: r.byId, action: r.action as Action, createdAt: r.createdAt, name: who.get(r.userId)?.name ?? null, email: who.get(r.userId)?.email ?? "", byName: who.get(r.byId)?.name ?? null }));
  },
};
