// Postgres storage for squads (friend groups) and game nights. The rules live in groups.service.ts.
import prisma from "../lib/prisma";
import type { GroupStore, MemberRow, NightRow, RsvpRow } from "./groups.service";

const nightOf = (n: any): NightRow => n as NightRow;
const memberOf = (m: { groupId: string; userId: string; role: string; joinedAt: Date; user: { username: string | null; bannedAt: Date | null } }): MemberRow =>
  ({ groupId: m.groupId, userId: m.userId, role: m.role === "owner" ? "owner" : "member", joinedAt: m.joinedAt, username: m.user.bannedAt ? null : m.user.username });

export const prismaGroupStore: GroupStore = {
  groupsOf: async (userId) => {
    const rows = await prisma.friendGroupMember.findMany({ where: { userId }, orderBy: { joinedAt: "asc" }, include: { group: { include: { _count: { select: { members: true } } } } } });
    return rows.map((r) => ({ group: r.group, role: r.role === "owner" ? "owner" : "member", members: r.group._count.members }));
  },
  group: (id) => prisma.friendGroup.findUnique({ where: { id } }),
  byInvite: (code) => prisma.friendGroup.findUnique({ where: { inviteCode: code } }),
  members: async (groupId) =>
    (await prisma.friendGroupMember.findMany({ where: { groupId }, include: { user: { select: { username: true, bannedAt: true } } } })).map(memberOf),
  createGroup: (name, inviteCode, ownerId) =>
    prisma.friendGroup.create({ data: { name, inviteCode, members: { create: { userId: ownerId, role: "owner" } } } }),
  addMember: async (groupId, userId, role) => {
    await prisma.friendGroupMember.upsert({ where: { groupId_userId: { groupId, userId } }, create: { groupId, userId, role }, update: {} });
  },
  removeMember: async (groupId, userId) => {
    await prisma.friendGroupMember.deleteMany({ where: { groupId, userId } });
  },
  setRole: async (groupId, userId, role) => {
    await prisma.friendGroupMember.updateMany({ where: { groupId, userId }, data: { role } });
  },
  updateGroup: async (id, patch) => {
    await prisma.friendGroup.update({ where: { id }, data: patch });
  },
  deleteGroup: async (id) => {
    await prisma.friendGroup.deleteMany({ where: { id } });
  },
  nights: async (groupId) => (await prisma.gameNight.findMany({ where: { groupId }, orderBy: { createdAt: "asc" } })).map(nightOf),
  night: async (id) => {
    const n = await prisma.gameNight.findUnique({ where: { id } });
    return n ? nightOf(n) : null;
  },
  createNight: async (n) => nightOf(await prisma.gameNight.create({ data: n })),
  updateNight: async (id, patch) => {
    await prisma.gameNight.update({ where: { id }, data: patch });
  },
  deleteNight: async (id) => {
    await prisma.gameNight.deleteMany({ where: { id } });
  },
  rsvps: async (ids) => (ids.length ? ((await prisma.gameNightRsvp.findMany({ where: { nightId: { in: ids } } })) as RsvpRow[]) : []),
  setRsvp: async (r) => {
    await prisma.gameNightRsvp.upsert({ where: { nightId_userId: { nightId: r.nightId, userId: r.userId } }, create: r, update: { answer: r.answer, forStart: r.forStart } });
  },
  deck: (slug) => prisma.customGame.findUnique({ where: { slug }, select: { slug: true, title: true, kind: true, status: true, authorId: true } }),
  stats: (userIds, since) => prisma.gameStat.findMany({
    where: { userId: { in: userIds }, ...(since ? { createdAt: { gte: since } } : {}) }, orderBy: { createdAt: "desc" }, take: 20_000,
    select: { userId: true, game: true, pool: true, result: true, score: true, createdAt: true },
  }),
  dailies: async (userIds, days) =>
    (await prisma.dailyResult.findMany({ where: { userId: { in: userIds }, day: { in: days } }, select: { userId: true, game: true, day: true, score: true } }))
      .flatMap((d) => (d.userId ? [{ userId: d.userId, game: d.game, day: d.day, score: d.score }] : [])),
};
