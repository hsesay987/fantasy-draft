import { beforeEach, describe, expect, it } from "vitest";
import * as R from "./rankings.service";
import { memoryRankStore } from "./rankings.memory";
import { builtInLists, type BuiltInList } from "../shared/topicDraft/rankings";

const typed = (k: number, from = 1) => Array.from({ length: k }, (_, i) => ({ name: `Pick ${i + from}` }));
const okMod = async () => ({ ok: true as const });
const badMod = async () => ({ ok: false as const, reason: "Please keep it friendly." });
const must = <T>(r: T | R.Fail): T => { if ((r as R.Fail).ok === false) throw new Error((r as R.Fail).error); return r as T; };

let store: R.RankStore;
beforeEach(() => { store = memoryRankStore(); });

async function published(author = "u1", n = 6) {
  const saved = must(await R.saveList(store, author, { title: "Best picks", entries: typed(n) }));
  must(await R.publishList(store, okMod, author, saved.list.id));
  return saved.list;
}

describe("voting", () => {
  it("counts a thumb, clears it when repeated, and flips it the other way", async () => {
    const list = await published();
    const open = must(await R.open(store, list.slug, "u2"));
    const e = open.entries[0]!.id;
    expect(must(await R.vote(store, e, "u2", 1))).toMatchObject({ ups: 1, downs: 0, mine: 1 });
    expect(must(await R.vote(store, e, "u2", 1))).toMatchObject({ ups: 0, downs: 0, mine: 0, score: 0 });
    must(await R.vote(store, e, "u2", 1));
    expect(must(await R.vote(store, e, "u2", -1))).toMatchObject({ ups: 0, downs: 1, mine: -1 });
    expect(must(await R.open(store, list.slug, "u2")).entries.find((x) => x.id === e)).toMatchObject({ downs: 1, mine: -1 });
  });

  it("refuses junk values and entries on unpublished lists", async () => {
    const saved = must(await R.saveList(store, "u1", { title: "Draft list", entries: typed(5) }));
    const draftEntry = (await store.entries(saved.list.id))[0]!.id;
    expect(await R.vote(store, draftEntry, "u2", 1)).toMatchObject({ ok: false, status: 404 });
    const list = await published();
    const e = must(await R.open(store, list.slug)).entries[0]!.id;
    expect(await R.vote(store, e, "u2", 2)).toMatchObject({ ok: false, status: 400 });
  });

  it("orders entries by score, then votes, then the author's order", async () => {
    const list = await published("u1", 6);
    const ids = must(await R.open(store, list.slug)).entries.map((x) => x.id);
    for (const u of ["a", "b", "c"]) must(await R.vote(store, ids[5]!, u, 1));
    must(await R.vote(store, ids[4]!, "a", 1));
    const order = must(await R.open(store, list.slug)).entries.map((x) => x.name);
    expect(order.slice(0, 3)).toEqual(["Pick 6", "Pick 5", "Pick 1"]);
  });
});

describe("player lists", () => {
  it("saves, checks and keeps an author's unfinished work", async () => {
    const r = must(await R.saveList(store, "u1", { title: "Short", entries: typed(4) }));
    expect(r.errors?.join()).toMatch(/between 5 and 50/);
    expect(await R.publishList(store, okMod, "u1", r.list.id)).toMatchObject({ ok: false, status: 400 });
  });

  it("caps lists per author", async () => {
    for (let i = 0; i < 40; i++) must(await R.saveList(store, "u1", { title: `List ${i}`, entries: typed(5) }));
    expect(await R.saveList(store, "u1", { title: "One more", entries: typed(5) })).toMatchObject({ ok: false, status: 403 });
  });

  it("only publishes friendly lists, and only the author's own", async () => {
    const r = must(await R.saveList(store, "u1", { title: "Best picks", entries: typed(5) }));
    expect(await R.publishList(store, badMod, "u1", r.list.id)).toMatchObject({ ok: false, error: "Please keep it friendly." });
    expect(await R.publishList(store, okMod, "u2", r.list.id)).toMatchObject({ ok: false, status: 404 });
  });

  it("an edit to a published list is moderated before it goes live", async () => {
    const list = await published("u1", 6);
    expect(await R.saveList(store, "u1", { title: "Rude title", entries: typed(6) }, list.id, badMod)).toMatchObject({ ok: false, error: "Please keep it friendly." });
    expect((await store.listById(list.id))!.title).toBe("Best picks");
    must(await R.saveList(store, "u1", { title: "Better picks", entries: typed(6) }, list.id, okMod));
    expect((await store.listById(list.id))!.title).toBe("Better picks");
  });

  it("keeps votes on entries that stay when the author edits", async () => {
    const list = await published("u1", 6);
    const first = must(await R.open(store, list.slug)).entries.find((x) => x.name === "Pick 1")!;
    must(await R.vote(store, first.id, "u2", 1));
    must(await R.saveList(store, "u1", { title: "Best picks", entries: [...typed(5), { name: "New one" }] }, list.id));
    const after = must(await R.open(store, list.slug)).entries;
    expect(after.find((x) => x.name === "Pick 1")).toMatchObject({ ups: 1 });
    expect(after.some((x) => x.name === "Pick 6")).toBe(false);
    const six = must(await R.saveList(store, "u1", { title: "Best picks", entries: [...typed(5), { name: "New one" }, { name: "Pick 6" }] }, list.id));
    const gone = must(await R.open(store, list.slug)).entries.find((x) => x.name === "Pick 6")!;
    must(await R.vote(store, gone.id, "u3", 1));
    expect((await store.listById(list.id))!.votes).toBe(2);
    must(await R.saveList(store, "u1", { title: "Best picks", entries: [...typed(5), { name: "New one" }] }, six.list.id));
    expect((await store.listById(list.id))!.votes).toBe(1);
  });

  it("hides a list from the hub at 5 reports, and lets one person report once", async () => {
    const list = await published();
    expect(must(await R.hub(store)).newest.map((l) => l.slug)).toContain(list.slug);
    expect(must(await R.reportList(store, list.slug, "r0", "spam"))).toEqual({ ok: true });
    must(await R.reportList(store, list.slug, "r0", "spam"));
    expect((await store.listById(list.id))!.reports).toBe(1);
    for (const u of ["r1", "r2", "r3", "r4"]) must(await R.reportList(store, list.slug, u, "spam"));
    expect(must(await R.hub(store)).newest.map((l) => l.slug)).not.toContain(list.slug);
  });

  it("lists an author's own drafts and published lists", async () => {
    await published("u1");
    must(await R.saveList(store, "u1", { title: "Still writing", entries: typed(2) }));
    must(await R.saveList(store, "u2", { title: "Someone else", entries: typed(5) }));
    expect((await R.mineLists(store, "u1")).map((l) => l.title).sort()).toEqual(["Best picks", "Still writing"]);
  });
});

describe("built-in lists", () => {
  const spec = (names: string[]): BuiltInList => ({ slug: "topic-test", kind: "category", topicId: "test", title: "Best of Test", description: "", entries: names.map((n) => ({ key: n.toLowerCase(), name: n })) });

  it("syncs without duplicates and hides removed entries with their votes", async () => {
    await R.syncBuiltIns(store, [spec(["Alpha", "Bravo", "Charlie"])]);
    await R.syncBuiltIns(store, [spec(["Alpha", "Bravo", "Charlie"])]);
    const first = must(await R.open(store, "topic-test"));
    expect(first.entries).toHaveLength(3);
    const charlie = first.entries.find((x) => x.name === "Charlie")!;
    must(await R.vote(store, charlie.id, "u2", 1));
    await R.syncBuiltIns(store, [spec(["Alpha", "Bravo", "Delta"])]);
    expect(must(await R.open(store, "topic-test")).entries.map((x) => x.name).sort()).toEqual(["Alpha", "Bravo", "Delta"]);
    await R.syncBuiltIns(store, [spec(["Alpha", "Bravo", "Charlie", "Delta"])]);
    expect(must(await R.open(store, "topic-test")).entries.find((x) => x.name === "Charlie")).toMatchObject({ ups: 1 });
  });

  it("can't be edited, published or reported by players", async () => {
    await R.syncBuiltIns(store, [spec(["Alpha", "Bravo", "Charlie", "Delta", "Echo"])]);
    const id = (await store.listBySlug("topic-test"))!.id;
    expect(await R.saveList(store, "u1", { title: "Mine now", entries: typed(5) }, id)).toMatchObject({ ok: false, status: 404 });
    expect(await R.reportList(store, "topic-test", "u1", "spam")).toMatchObject({ ok: false, status: 400 });
  });
});

describe("mature lists and admin review", () => {
  const spicy = async () => ({ ok: true as const, mature: true });

  it("a mature list (author's tick or the filter) leaves the rankings page unless the viewer asks for mature lists", async () => {
    const saved = must(await R.saveList(store, "u1", { title: "After dark picks", entries: typed(6), mature: true }));
    must(await R.publishList(store, okMod, "u1", saved.list.id));
    const other = must(await R.saveList(store, "u2", { title: "Spicy picks", entries: typed(6) }));
    expect(must(await R.publishList(store, spicy, "u2", other.list.id)).list).toMatchObject({ mature: true });
    await published("u3");
    expect(must(await R.hub(store)).newest.map((l) => l.title)).toEqual(["Best picks"]);
    expect(must(await R.hub(store, true)).newest).toHaveLength(3);
  });

  it("lists unreviewed work, and an admin can approve, label, hide and bring back a list", async () => {
    const list = await published();
    expect((await R.reviewLists(store, { filter: "unreviewed" })).lists.map((l) => l.id)).toEqual([list.id]);
    must(await R.reviewRankList(store, list.id, "mature"));
    expect((await R.reviewLists(store, { filter: "unreviewed" })).lists).toEqual([]);
    expect((await R.reviewLists(store, { filter: "mature" })).lists.map((l) => l.id)).toEqual([list.id]);
    must(await R.reviewRankList(store, list.id, "hide"));
    expect(await R.open(store, list.slug, "u2")).toMatchObject({ ok: false, status: 404 });
    expect(await R.publishList(store, okMod, "u1", list.id)).toMatchObject({ ok: false, status: 403 });
    expect(await R.unpublishList(store, "u1", list.id)).toMatchObject({ ok: false, status: 403 });
    must(await R.reviewRankList(store, list.id, "approve"));
    expect(must(await R.open(store, list.slug, "u2")).list.status).toBe("published");
    // An edit puts it back on the review list.
    must(await R.saveList(store, "u1", { title: "Best picks again", entries: typed(6) }, list.id, okMod));
    expect((await R.reviewLists(store, { filter: "unreviewed" })).lists.map((l) => l.id)).toEqual([list.id]);
    expect(await R.reviewRankList(store, list.id, "explode")).toMatchObject({ ok: false, status: 400 });
  });

  it("only players' lists can be reviewed", async () => {
    await R.syncBuiltIns(store, [{ slug: "topic-test", kind: "topics", title: "Topics", description: "", entries: [{ key: "a", name: "A" }] } as BuiltInList]);
    const builtIn = (await store.listBySlug("topic-test"))!;
    expect(await R.reviewRankList(store, builtIn.id, "hide")).toMatchObject({ ok: false, status: 404 });
    expect((await R.reviewLists(store, { filter: "all" })).lists).toEqual([]);
  });
});

describe("stat rankings for tuning", () => {
  const ids = ["superman", "batman", "wonder-woman", "the-flash", "aquaman", "cyborg"];
  const powerList = (): BuiltInList => {
    const l = builtInLists().find((x) => x.slug === "stat-superheroes-power")!;
    return { ...l, entries: l.entries.filter((e) => ids.includes(e.key)) };
  };
  async function voted(thumbs: Record<string, number>) {
    await R.syncBuiltIns(store, [powerList()]);
    const open = must(await R.open(store, "stat-superheroes-power"));
    for (const [key, n] of Object.entries(thumbs)) {
      const e = open.entries.find((x) => x.key === key)!;
      for (let i = 0; i < Math.abs(n); i++) must(await R.vote(store, e.id, `voter-${key}-${i}`, n > 0 ? 1 : -1));
    }
  }

  it("puts each thing's stat next to its community rank, biggest disagreement first", async () => {
    // Players think Batman is the strongest and Superman the weakest: the opposite of the stats.
    await voted({ batman: 9, cyborg: 4, superman: -6 });
    const t = must(await R.tuning(store, "stat-superheroes-power"));
    expect(t.stat).toMatchObject({ key: "power", label: "raw power" });
    expect(t.rows.slice(0, 3).map((r) => r.key).sort()).toEqual(["batman", "superman"].concat("cyborg").sort());
    const bat = t.rows.find((r) => r.key === "batman")!;
    expect(bat).toMatchObject({ name: "Batman", value: 30, ups: 9, communityRank: 1, statRank: 3 });
    expect(bat.gap).toBe(2); // the community puts it 2 places higher than its stat
    expect(t.rows.find((r) => r.key === "superman")).toMatchObject({ communityRank: 3, statRank: 1, gap: -2 });
    // Things nobody voted on come last, with no rank to compare.
    expect(t.rows.at(-1)).toMatchObject({ communityRank: null, gap: null });
    expect(Math.abs(t.rows[0]!.gap!)).toBeGreaterThanOrEqual(Math.abs(t.rows[1]!.gap ?? 0));
  });

  it("things players rate the same share a rank, so a tie never looks like a disagreement", async () => {
    await voted({ batman: 1, cyborg: 1, aquaman: 1 });
    const t = must(await R.tuning(store, "stat-superheroes-power"));
    expect(t.rows.filter((r) => r.gap != null).map((r) => [r.key, r.communityRank])).toEqual(expect.arrayContaining([["batman", 1], ["cyborg", 1], ["aquaman", 1]]));
    expect(t.rows.find((r) => r.key === "aquaman")).toMatchObject({ statRank: 1, gap: 0 });
  });

  it("only stat lists can be tuned", async () => {
    await R.syncBuiltIns(store, [{ slug: "topic-test", kind: "category", topicId: "test", title: "Best of Test", description: "", entries: [{ key: "alpha", name: "Alpha" }] }]);
    expect(await R.tuning(store, "topic-test")).toMatchObject({ ok: false, status: 404 });
    expect(await R.tuning(store, "nope")).toMatchObject({ ok: false, status: 404 });
  });

  it("exports any list as CSV, in rank order, with stat columns on a stat list", async () => {
    await voted({ batman: 3 });
    const stat = must(await R.csv(store, "stat-superheroes-power"));
    const lines = stat.csv.trim().split("\n");
    expect(lines[0]).toBe("rank,name,key,ups,downs,score,stat,stat_rank,gap");
    expect(lines[1]).toMatch(/^1,Batman,batman,3,0,0\.\d+,30,1,0$/);
    expect(lines).toHaveLength(1 + ids.length);
    expect(stat.filename).toBe("stat-superheroes-power.csv");
    const list = await published();
    const p = must(await R.csv(store, list.slug));
    expect(p.csv.split("\n")[0]).toBe("rank,name,key,ups,downs,score");
    expect(await R.csv(store, "nope")).toMatchObject({ ok: false, status: 404 });
  });

  it("quotes names that would break a CSV row", async () => {
    const saved = must(await R.saveList(store, "u1", { title: "Odd names", entries: [{ name: "Tom, Jerry" }, { name: 'The "Rock"' }, ...typed(3)] }));
    must(await R.publishList(store, okMod, "u1", saved.list.id));
    const { csv } = must(await R.csv(store, saved.list.slug));
    expect(csv).toContain('"Tom, Jerry"');
    expect(csv).toContain('"The ""Rock"""');
  });
});
