// Runs against a real Postgres only when RANKINGS_PG_URL points at a migrated test database (it writes rows there).
import { afterAll, describe, expect, it } from "vitest";

const url = process.env.RANKINGS_PG_URL;

describe.skipIf(!url)("rankings store on Postgres", () => {
  it("keeps entry and list totals exact when votes land at the same time", async () => {
    process.env.DATABASE_URL = url;
    const { default: prisma } = await import("../lib/prisma");
    const { prismaRankStore: store } = await import("./rankings.store");
    const tag = `race${Date.now()}`;
    const users = await Promise.all(Array.from({ length: 30 }, (_, i) => prisma.user.create({ data: { id: `${tag}-u${i}`, email: `${tag}-u${i}@local.test`, name: `U${i}` } })));
    const list = await store.createList({ slug: tag.slice(-12), kind: "player", authorId: users[0]!.id, title: "Race", description: "" });
    await store.setEntries(list.id, [{ key: "t:race", name: "Race" }], false);
    const [entry] = await store.entries(list.id);
    try {
      await Promise.all(users.slice(1).map((u) => store.vote(entry!.id, u.id, 1, (a, b) => a - b)));
      // The same voter from two tabs at once is still one vote.
      await Promise.all(Array.from({ length: 4 }, () => store.vote(entry!.id, users[0]!.id, 1, (a, b) => a - b)));
      const e = await prisma.rankEntry.findUniqueOrThrow({ where: { id: entry!.id } });
      const l = await prisma.rankList.findUniqueOrThrow({ where: { id: list.id } });
      expect(e.ups).toBe(30);
      expect(l.votes).toBe(30);
    } finally {
      await prisma.rankList.delete({ where: { id: list.id } });
      await prisma.user.deleteMany({ where: { id: { startsWith: tag } } });
    }
  });
  afterAll(async () => { if (url) { const { default: prisma } = await import("../lib/prisma"); await prisma.$disconnect(); } });
});
