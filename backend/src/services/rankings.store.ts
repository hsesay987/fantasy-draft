// Postgres storage for rankings (see rankings.service.ts for the rules).
import prisma from "../lib/prisma";
import { REVIEW_PRISMA } from "./review";
import type { EntryRow, ListRow, RankStore } from "./rankings.service";

const include = { author: { select: { name: true, username: true } }, _count: { select: { entries: { where: { hidden: false } } } } } as const;
const row = (l: any): ListRow => {
  const { author, _count, ...rest } = l;
  return { ...rest, authorName: author?.username ?? author?.name ?? null, entryCount: _count?.entries ?? 0 };
};

export const prismaRankStore: RankStore = {
  listBySlug: async (slug) => { const l = await prisma.rankList.findUnique({ where: { slug }, include }); return l ? row(l) : null; },
  listById: async (id) => { const l = await prisma.rankList.findUnique({ where: { id }, include }); return l ? row(l) : null; },
  entries: (listId) => prisma.rankEntry.findMany({ where: { listId, hidden: false } }) as Promise<EntryRow[]>,
  entry: (id) => prisma.rankEntry.findUnique({ where: { id } }) as Promise<EntryRow | null>,
  myVotes: async (listId, userId) => {
    const vs = await prisma.rankVote.findMany({ where: { userId, entry: { listId } }, select: { entryId: true, value: true } });
    return Object.fromEntries(vs.map((v) => [v.entryId, v.value === 1 ? 1 : -1]));
  },
  // Votes on one entry take turns (the entry row is locked first), and the counts are recounted from the votes,
  // so two voters at once, or one voter in two tabs, cannot make the totals drift.
  vote: (entryId, userId, value, score) =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "RankEntry" WHERE id = ${entryId} FOR UPDATE`;
      const key = { entryId_userId: { entryId, userId } };
      const before = await tx.rankVote.findUnique({ where: key });
      if (value === 0) { if (before) await tx.rankVote.delete({ where: key }); }
      else await tx.rankVote.upsert({ where: key, create: { entryId, userId, value }, update: { value } });
      const [ups, downs] = await Promise.all([tx.rankVote.count({ where: { entryId, value: 1 } }), tx.rankVote.count({ where: { entryId, value: -1 } })]);
      const s = score(ups, downs);
      const e = await tx.rankEntry.update({ where: { id: entryId }, data: { ups, downs, score: s } });
      const change = (value === 0 ? 0 : 1) - (before ? 1 : 0);
      if (change) await tx.rankList.update({ where: { id: e.listId }, data: { votes: { increment: change } } });
      return { ups, downs, score: s };
    }),
  createList: async (data) => row(await prisma.rankList.create({ data: { ...data, topicId: data.topicId ?? null, authorId: data.authorId ?? null }, include })),
  updateList: async (id, patch) => row(await prisma.rankList.update({ where: { id }, data: patch, include })),
  setEntries: (listId, specs, hideMissing) =>
    prisma.$transaction(async (tx) => {
      const keys = specs.map((s) => s.key);
      if (hideMissing) await tx.rankEntry.updateMany({ where: { listId, key: { notIn: keys } }, data: { hidden: true } });
      else {
        // Deleting entries deletes their votes, so the list's vote total drops with them.
        const gone = await tx.rankVote.count({ where: { entry: { listId, key: { notIn: keys } } } });
        await tx.rankEntry.deleteMany({ where: { listId, key: { notIn: keys } } });
        if (gone) await tx.rankList.update({ where: { id: listId }, data: { votes: { decrement: gone } } });
      }
      const existing = new Map((await tx.rankEntry.findMany({ where: { listId }, select: { id: true, key: true, name: true, sortOrder: true, hidden: true, imageQuery: true, topicId: true, entitySlug: true } })).map((e) => [e.key, e]));
      const fresh: any[] = [];
      for (const [sortOrder, s] of specs.entries()) {
        const fields = { name: s.name, topicId: s.topicId ?? null, entitySlug: s.entitySlug ?? null, imageQuery: s.imageQuery ?? null, sortOrder, hidden: false };
        const e = existing.get(s.key);
        if (!e) fresh.push({ listId, key: s.key, ...fields });
        else if (Object.entries(fields).some(([k, v]) => (e as any)[k] !== v)) await tx.rankEntry.update({ where: { id: e.id }, data: fields });
      }
      if (fresh.length) await tx.rankEntry.createMany({ data: fresh, skipDuplicates: true });
    }, { timeout: 30_000 }),
  byAuthor: async (authorId) => (await prisma.rankList.findMany({ where: { authorId }, orderBy: { updatedAt: "desc" }, include })).map(row),
  countByAuthor: (authorId) => prisma.rankList.count({ where: { authorId, status: { not: "removed" } } }),
  browse: async ({ kind, sort, hideReportedAt, take, skip, mature }) =>
    (await prisma.rankList.findMany({
      where: { kind, status: "published", reports: { lt: hideReportedAt }, ...(mature ? {} : { mature: false }) },
      orderBy: sort === "new" ? [{ publishedAt: "desc" }] : [{ votes: "desc" }, { publishedAt: "desc" }],
      take, skip, include,
    })).map(row),
  review: async ({ filter, take }) => (await prisma.rankList.findMany({ where: { kind: "player", ...REVIEW_PRISMA[filter] }, orderBy: { updatedAt: "desc" }, take, include })).map(row),
  report: (listId, userId, reason) =>
    prisma.$transaction(async (tx) => {
      if (await tx.rankListReport.findUnique({ where: { listId_userId: { listId, userId } } })) return false;
      await tx.rankListReport.create({ data: { listId, userId, reason } });
      await tx.rankList.update({ where: { id: listId }, data: { reports: { increment: 1 } } });
      return true;
    }),
};
