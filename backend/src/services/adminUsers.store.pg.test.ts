// Runs against a real Postgres only when RANKINGS_PG_URL points at a migrated test database (it writes rows there).
import { afterAll, describe, expect, it } from "vitest";

const url = process.env.RANKINGS_PG_URL;

describe.skipIf(!url)("admin user store on Postgres", () => {
  it("bans (hiding published work), unbans (restoring it), and erases everything an account made", async () => {
    process.env.DATABASE_URL = url;
    const { default: prisma } = await import("../lib/prisma");
    const { prismaAdminStore: store } = await import("./adminUsers.store");
    const tag = `rm${Date.now()}`;
    const [bad, other] = await Promise.all([
      prisma.user.create({ data: { id: `${tag}-bad`, email: `${tag}-bad@local.test`, name: "Bad" } }),
      prisma.user.create({ data: { id: `${tag}-ok`, email: `${tag}-ok@local.test`, name: "Ok" } }),
    ]);
    const mk = (id: string, authorId: string, status: string) =>
      prisma.customGame.create({ data: { id, slug: id.slice(-8), authorId, kind: "summit", title: id, status, content: {} } });
    try {
      const pub = await mk(`${tag}-g1`, bad.id, "published");
      const draft = await mk(`${tag}-g2`, bad.id, "draft");
      const theirs = await mk(`${tag}-g3`, other.id, "published");
      const list = await prisma.rankList.create({ data: { slug: `${tag}-l`, kind: "player", authorId: other.id, title: "L", status: "published" } });
      const entry = await prisma.rankEntry.create({ data: { listId: list.id, key: "t:a", name: "A", ups: 1, score: 0.2 } });
      await prisma.rankVote.create({ data: { entryId: entry.id, userId: bad.id, value: 1 } });
      await prisma.rankList.update({ where: { id: list.id }, data: { votes: 1 } });
      await prisma.customGameRating.create({ data: { gameId: theirs.id, voter: bad.id, value: 1 } });
      await prisma.customGame.update({ where: { id: theirs.id }, data: { likes: 1 } });

      await store.ban(bad.id, "spam");
      expect((await prisma.customGame.findUniqueOrThrow({ where: { id: pub.id } })).status).toBe("hidden");
      expect((await prisma.customGame.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("draft");
      expect((await prisma.user.findUniqueOrThrow({ where: { id: bad.id } })).banReason).toBe("spam");

      await store.unban(bad.id);
      expect((await prisma.customGame.findUniqueOrThrow({ where: { id: pub.id } })).status).toBe("published");
      expect((await prisma.user.findUniqueOrThrow({ where: { id: bad.id } })).bannedAt).toBeNull();

      await store.erase(bad.id);
      expect(await prisma.user.findUnique({ where: { id: bad.id } })).toBeNull();
      expect(await prisma.customGame.count({ where: { authorId: bad.id } })).toBe(0);
      expect(await prisma.rankEntry.findUniqueOrThrow({ where: { id: entry.id } })).toMatchObject({ ups: 0, downs: 0 });
      expect((await prisma.rankList.findUniqueOrThrow({ where: { id: list.id } })).votes).toBe(0);
      expect((await prisma.customGame.findUniqueOrThrow({ where: { id: theirs.id } })).likes).toBe(0);
    } finally {
      await prisma.rankList.deleteMany({ where: { slug: `${tag}-l` } });
      await prisma.customGame.deleteMany({ where: { id: { startsWith: tag } } });
      await prisma.user.deleteMany({ where: { id: { startsWith: tag } } });
    }
  });
  afterAll(async () => { if (url) { const { default: prisma } = await import("../lib/prisma"); await prisma.$disconnect(); } });
});
