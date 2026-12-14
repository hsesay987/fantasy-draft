import { describe, expect, it } from "vitest";
import * as C from "./customGames.service";
import type { CustomStore, Row } from "./customGames.service";

/** The store's contract, in memory. */
function memory(): CustomStore & { rows: Row[] } {
  const rows: Row[] = [];
  const votes = new Map<string, number>(), reports = new Set<string>();
  let n = 0;
  const find = (id: string) => rows.find((r) => r.id === id)!;
  return {
    rows,
    create: async (d) => { const r: Row = { ...d, id: `g${++n}`, authorName: "Ann", status: "draft", visibility: "public", plays: 0, likes: 0, dislikes: 0, reports: 0, mature: false, matureSource: null, reviewedAt: null, featuredAt: null, aiFlags: null, aiFlagCount: 0, aiCheckedAt: null, source: "community", preApprovedAt: null, updatedAt: new Date(n), publishedAt: null }; rows.push(r); return r; },
    update: async (id, patch) => Object.assign(find(id), patch, { updatedAt: new Date(++n) }),
    byId: async (id) => rows.find((r) => r.id === id) ?? null,
    bySlug: async (slug) => rows.find((r) => r.slug === slug) ?? null,
    byAuthor: async (a) => rows.filter((r) => r.authorId === a),
    countByAuthor: async (a) => rows.filter((r) => r.authorId === a && r.status !== "removed").length,
    list: async ({ kind, sort, q, skip, take, hideReportedAt, mature }) =>
      rows.filter((r) => r.status === "published" && r.visibility === "public" && r.reports < hideReportedAt && (mature || !r.mature) && (!kind || r.kind === kind) && (!q || r.title.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => (sort === "new" ? b.publishedAt!.getTime() - a.publishedAt!.getTime() : sort === "top" ? b.likes - a.likes : b.plays - a.plays)).slice(skip, skip + take),
    addPlay: async (id) => { find(id).plays++; },
    rate: async (id, voter, value) => {
      votes.set(`${id}|${voter}`, value);
      const mine = [...votes].filter(([k]) => k.startsWith(`${id}|`)).map(([, v]) => v);
      return Object.assign(find(id), { likes: mine.filter((v) => v === 1).length, dislikes: mine.filter((v) => v === -1).length });
    },
    report: async (id, reporter) => { const k = `${id}|${reporter}`; if (reports.has(k)) return false; reports.add(k); find(id).reports++; return true; },
    reported: async (min) => rows.filter((r) => r.reports >= min),
    review: async ({ filter, kind }) => rows.filter((r) => (!kind || r.kind === kind) && C.REVIEW_WHERE[filter](r)),
    flagged: async () => rows.filter((r) => (r.status === "published" || r.status === "hidden") && r.aiFlagCount > 0 && !r.reviewedAt),
    featured: async () => rows.filter((r) => r.status === "published" && !r.mature && r.featuredAt).sort((a, b) => b.featuredAt!.getTime() - a.featuredAt!.getTime()),
    lineup: async () => rows.filter((r) => r.status === "published" && !r.mature && (r.preApprovedAt || r.featuredAt)),
  };
}

const hotair = (title = "Family answers") => ({ kind: "hotair", title, description: "", content: { surveys: Array.from({ length: 5 }, (_, s) => ({ q: `Name something ${s}`, answers: ["Alpha", "Bravo", "Charlie"] })) } });
const clean = async () => ({ ok: true });
const must = <T extends { ok: boolean }>(r: T) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r as Extract<T, { ok: true }>; };
const voter = (n: number) => `voter-${String(n).padStart(6, "0")}`;

async function published(store: CustomStore, author = "u1", title?: string) {
  const g = must(await C.save(store, author, hotair(title))).game;
  must(await C.publish(store, clean, author, g.id, "public"));
  return g;
}

describe("writing a custom game", () => {
  it("saves an unfinished draft and says what is still wrong with it", async () => {
    const store = memory();
    const r = must(await C.save(store, "u1", { kind: "hotair", title: "Half done", content: { surveys: [{ q: "Only one", answers: ["a"] }] } }));
    expect(r.game.status).toBe("draft");
    expect(r.game.errors?.join()).toMatch(/between 5 and 20/);
    expect(r.game.slug).toMatch(/^[a-z2-9]{8}$/);
  });

  it("saves and publishes every kind, party decks included", async () => {
    const store = memory();
    const dodge = { kind: "dodge", title: "Kitchen dodge", description: "", content: { categories: Array.from({ length: 12 }, (_, i) => `Kitchen thing ${i + 1}`) } };
    const g = must(await C.save(store, "u1", dodge)).game;
    expect(g.kind).toBe("dodge");
    must(await C.publish(store, clean, "u1", g.id, "public"));
    expect(await C.save(store, "u1", { kind: "nonsense", title: "Nope", content: {} })).toMatchObject({ ok: false, status: 400 });
  });

  it("other players never get a Say Less deck's words; its author does", async () => {
    const store = memory();
    const words = Array.from({ length: 20 }, (_, i) => ({ name: `Secret word ${i + 1}`, par: 3 }));
    const g = must(await C.save(store, "u1", { kind: "sayless", title: "Hush deck", content: { words } })).game;
    must(await C.publish(store, clean, "u1", g.id, "public"));
    const seen = JSON.stringify(must(await C.open(store, g.slug, "u2")).game);
    expect(seen).not.toContain("Secret word");
    expect(JSON.stringify(must(await C.open(store, g.slug)).game)).not.toContain("Secret word");
    expect(JSON.stringify(must(await C.open(store, g.slug, "u1")).game)).toContain("Secret word 1");
  });

  it("an edit to a published game is moderated before it goes live", async () => {
    const store = memory();
    const g = await published(store);
    const deny = async () => ({ ok: false, reason: "That text isn't allowed." });
    expect(await C.save(store, "u1", hotair("Rude title"), g.id, deny)).toMatchObject({ ok: false, error: "That text isn't allowed." });
    expect(store.rows[0]!.title).toBe("Family answers");
    must(await C.save(store, "u1", hotair("Nice title"), g.id, clean));
    expect(store.rows[0]!.title).toBe("Nice title");
  });

  it("will not publish until it is valid, and not if moderation objects", async () => {
    const store = memory();
    const half = must(await C.save(store, "u1", { kind: "hotair", title: "Half done", content: { surveys: [] } })).game;
    expect(await C.publish(store, clean, "u1", half.id, "public")).toMatchObject({ ok: false, status: 400 });
    const good = must(await C.save(store, "u1", hotair())).game;
    expect(await C.publish(store, async () => ({ ok: false, reason: "That text isn't allowed." }), "u1", good.id, "public")).toMatchObject({ ok: false, error: "That text isn't allowed." });
    expect(store.rows.every((r) => r.status === "draft")).toBe(true);
  });

  it("only the author can change, publish or delete a game", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    expect(await C.save(store, "u2", hotair("Hijacked"), g.id)).toMatchObject({ ok: false, status: 404 });
    expect(await C.publish(store, clean, "u2", g.id, "public")).toMatchObject({ ok: false, status: 404 });
    expect(await C.remove(store, "u2", g.id)).toMatchObject({ ok: false, status: 404 });
    expect(store.rows[0]!.title).toBe("Family answers");
    expect((await C.remove(store, "admin", g.id, true)).ok).toBe(true);
  });

  it("a published game cannot be saved into a broken state", async () => {
    const store = memory();
    const g = await published(store);
    expect(await C.save(store, "u1", { kind: "hotair", title: "Broken", content: { surveys: [] } }, g.id)).toMatchObject({ ok: false, status: 400 });
    expect(must(await C.save(store, "u1", hotair("Renamed"), g.id)).game.title).toBe("Renamed");
  });

  it("caps how many games one author keeps, and refuses oversized content", async () => {
    const store = memory();
    for (let i = 0; i < C.MAX_PER_AUTHOR; i++) must(await C.save(store, "u1", hotair(`Game ${i}`)));
    expect(await C.save(store, "u1", hotair("One too many"))).toMatchObject({ ok: false, status: 400 });
    expect(await C.save(store, "u2", { kind: "hotair", title: "Huge", content: { blob: "x".repeat(250_000) } })).toMatchObject({ ok: false, status: 413 });
  });
});

describe("finding and opening games", () => {
  it("lists only public, published games; drafts and unlisted ones stay out", async () => {
    const store = memory();
    await published(store, "u1", "Listed");
    must(await C.save(store, "u1", hotair("Still a draft")));
    const hidden = must(await C.save(store, "u1", hotair("By link only"))).game;
    must(await C.publish(store, clean, "u1", hidden.id, "unlisted"));
    const { games } = await C.browse(store, {});
    expect(games.map((g) => g.title)).toEqual(["Listed"]);
    expect(games[0]).not.toHaveProperty("content");
    expect(must(await C.open(store, hidden.slug)).game.title).toBe("By link only");
  });

  it("a draft opens for its author only, and a removed game for nobody", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    expect(await C.open(store, g.slug)).toMatchObject({ ok: false, status: 404 });
    expect(await C.open(store, g.slug, "u2")).toMatchObject({ ok: false, status: 404 });
    expect(must(await C.open(store, g.slug, "u1")).game).toMatchObject({ mine: true, id: g.id });
    must(await C.remove(store, "u1", g.id));
    expect(await C.open(store, g.slug, "u1")).toMatchObject({ ok: false, status: 404 });
    expect(await C.mine(store, "u1")).toEqual([]);
  });

  it("filters by kind and search text, sorts, and pages", async () => {
    const store = memory();
    const a = await published(store, "u1", "Pizza night"), b = await published(store, "u1", "Road trip");
    must(await C.played(store, b.slug)); must(await C.played(store, b.slug)); must(await C.played(store, a.slug));
    expect((await C.browse(store, {})).games.map((g) => g.title)).toEqual(["Road trip", "Pizza night"]);
    expect((await C.browse(store, { q: "pizza" })).games.map((g) => g.title)).toEqual(["Pizza night"]);
    expect((await C.browse(store, { kind: "draft" })).games).toEqual([]);
    expect(C.parseList({ sort: "junk", kind: "x", page: "-3", q: "50%_off" })).toEqual({ kind: undefined, sort: "popular", q: "50  off", skip: 0, take: C.PAGE + 1, mature: false });
    for (let i = 0; i < C.PAGE; i++) await published(store, `u${i + 5}`, `Filler ${i}`);
    const first = await C.browse(store, {});
    expect(first.games).toHaveLength(C.PAGE);
    expect(first.more).toBe(true);
    expect((await C.browse(store, { page: 1 })).more).toBe(false);
  });
});

describe("playing, rating and reporting", () => {
  it("one voter has one thumb, and can change it", async () => {
    const store = memory();
    const g = await published(store);
    expect(must(await C.rate(store, g.slug, voter(1), 1))).toMatchObject({ likes: 1, dislikes: 0 });
    expect(must(await C.rate(store, g.slug, voter(2), 1))).toMatchObject({ likes: 2, dislikes: 0 });
    expect(must(await C.rate(store, g.slug, voter(1), -1))).toMatchObject({ likes: 1, dislikes: 1 });
    expect(await C.rate(store, g.slug, "x", 1)).toMatchObject({ ok: false, status: 400 });
    expect(await C.rate(store, g.slug, voter(3), 5)).toMatchObject({ ok: false, status: 400 });
  });

  it("drafts cannot be played, rated or reported", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    expect(await C.played(store, g.slug)).toMatchObject({ ok: false, status: 404 });
    expect(await C.rate(store, g.slug, voter(1), 1)).toMatchObject({ ok: false, status: 404 });
    expect(await C.report(store, g.slug, voter(1), "spam")).toMatchObject({ ok: false, status: 404 });
  });

  it("enough different reporters hide a game from the listings, but one person cannot do it alone", async () => {
    const store = memory();
    const g = await published(store);
    for (let i = 0; i < 9; i++) must(await C.report(store, g.slug, voter(1), "spam"));
    expect((await C.browse(store, {})).games).toHaveLength(1);
    for (let i = 2; i <= C.HIDE_AT_REPORTS; i++) must(await C.report(store, g.slug, voter(i), "offensive"));
    expect((await C.browse(store, {})).games).toHaveLength(0);
    expect(must(await C.open(store, g.slug)).game.title).toBe("Family answers");
    expect(await C.report(store, g.slug, voter(9), "because")).toMatchObject({ ok: false, status: 400 });
  });
});

describe("the mature label", () => {
  const spicy = async () => ({ ok: true, mature: true });

  it("an author can mark their game mature; it leaves the listings unless the viewer asks for mature games", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", { ...hotair("After dark"), mature: true })).game;
    must(await C.publish(store, clean, "u1", g.id, "public"));
    await published(store, "u2", "Daytime");
    expect((await C.browse(store, {})).games.map((x) => x.title)).toEqual(["Daytime"]);
    expect((await C.browse(store, { mature: "1" })).games.map((x) => x.title).sort()).toEqual(["After dark", "Daytime"]);
    const opened = must(await C.open(store, g.slug)).game;
    expect(opened).toMatchObject({ mature: true });
  });

  it("the filter labels grown-up text mature instead of refusing it, and the author can't untick that", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair("Spicy"))).game;
    expect(must(await C.publish(store, spicy, "u1", g.id, "public")).game).toMatchObject({ mature: true });
    expect(store.rows[0]).toMatchObject({ matureSource: "filter" });
    must(await C.save(store, "u1", { ...hotair("Spicy"), mature: false }, g.id, spicy));
    expect(store.rows[0]).toMatchObject({ mature: true, matureSource: "filter" });
  });
});

describe("admin review", () => {
  it("lists published work nobody has looked at, and an edit puts it back on the list", async () => {
    const store = memory();
    const g = await published(store);
    expect((await C.reviewList(store, { filter: "unreviewed" })).games.map((x) => x.id)).toEqual([g.id]);
    must(await C.review(store, g.id, "approve"));
    expect((await C.reviewList(store, { filter: "unreviewed" })).games).toEqual([]);
    must(await C.save(store, "u1", hotair("Family answers, again"), g.id, clean));
    expect((await C.reviewList(store, { filter: "unreviewed" })).games.map((x) => x.id)).toEqual([g.id]);
  });

  it("can mark a game mature or not, and that call stands until the content changes", async () => {
    const store = memory();
    const g = await published(store);
    must(await C.review(store, g.id, "mature"));
    expect(store.rows[0]).toMatchObject({ mature: true, matureSource: "admin" });
    expect((await C.reviewList(store, { filter: "mature" })).games.map((x) => x.id)).toEqual([g.id]);
    // The author can't untick an admin's mature label by saving.
    must(await C.save(store, "u1", { ...hotair(), mature: false }, g.id, clean));
    expect(store.rows[0]).toMatchObject({ mature: true });
    must(await C.review(store, g.id, "notmature"));
    expect(store.rows[0]).toMatchObject({ mature: false, matureSource: "admin" });
  });

  it("hides a game: gone from its link and the listings, and its author can't put it back up", async () => {
    const store = memory();
    const g = await published(store);
    must(await C.review(store, g.id, "hide"));
    expect(await C.open(store, g.slug, "u2")).toMatchObject({ ok: false, status: 404 });
    expect(must(await C.open(store, g.slug, "u1")).game.status).toBe("hidden");
    expect((await C.browse(store, {})).games).toEqual([]);
    expect(await C.publish(store, clean, "u1", g.id, "public")).toMatchObject({ ok: false, status: 403 });
    expect(await C.unpublish(store, "u1", g.id)).toMatchObject({ ok: false, status: 403 });
    expect((await C.reviewList(store, { filter: "hidden" })).games.map((x) => x.id)).toEqual([g.id]);
    // Approving puts it back, reports cleared so it shows in the listings again.
    store.rows[0]!.reports = 7;
    must(await C.review(store, g.id, "approve"));
    expect(store.rows[0]).toMatchObject({ status: "published", reports: 0 });
    expect((await C.browse(store, {})).games).toHaveLength(1);
  });

  it("lists reported work, opens anything in full and refuses unknown actions", async () => {
    const store = memory();
    const g = await published(store);
    const secret = must(await C.save(store, "u2", { kind: "sayless", title: "Secret words", description: "", content: { words: Array.from({ length: 20 }, (_, i) => ({ name: `Secret word ${i + 1}`, par: 3 })) } })).game;
    must(await C.publish(store, clean, "u2", secret.id, "public"));
    must(await C.report(store, g.slug, voter(1), "spam"));
    expect((await C.reviewList(store, { filter: "reported" })).games.map((x) => x.id)).toEqual([g.id]);
    expect((await C.reviewList(store, { filter: "all", kind: "sayless" })).games.map((x) => x.id)).toEqual([secret.id]);
    expect((must(await C.adminOpen(store, secret.slug)).game.content as { words: unknown[] }).words).toHaveLength(20);
    expect(await C.review(store, g.id, "explode")).toMatchObject({ ok: false, status: 400 });
    expect(await C.review(store, "nope", "approve")).toMatchObject({ ok: false, status: 404 });
  });
});

describe("adding a deck to the game", () => {
  const vote = (title = "Pizza votes") => ({ kind: "vote", title, description: "", content: { cards: Array.from({ length: 8 }, (_, i) => ({ prompt: `Pizza question ${i + 1}`, a: "Yes", b: "No" })) } });
  async function deck(store: CustomStore, input: object = vote()) {
    const g = must(await C.save(store, "u1", input)).game;
    must(await C.publish(store, clean, "u1", g.id, "public"));
    return g;
  }
  const picks = async (store: CustomStore) => (await C.featured(store)).games.map((x) => x.slug);

  it("an admin adds a published deck to the game and can take it out again", async () => {
    const store = memory();
    const g = await deck(store);
    expect(await picks(store)).toEqual([]);
    const r = must(await C.review(store, g.id, "feature")).game;
    expect(r.featuredAt).toEqual(expect.any(String));
    expect(await picks(store)).toEqual([g.slug]);
    expect((await C.reviewList(store, { filter: "featured" })).games.map((x) => x.id)).toEqual([g.id]);
    expect((await C.browse(store, {})).games[0]).toMatchObject({ featured: true });
    must(await C.review(store, g.id, "approve"));
    expect(await picks(store)).toEqual([g.slug]);
    must(await C.review(store, g.id, "unfeature"));
    expect(await picks(store)).toEqual([]);
  });

  it("tags every creation as community until an admin marks it official, and an edit keeps the tag", async () => {
    const store = memory();
    const g = await deck(store);
    expect((await C.browse(store, {})).games[0]).toMatchObject({ source: "community" });
    expect(must(await C.review(store, g.id, "official")).game).toMatchObject({ source: "official" });
    expect((await C.browse(store, {})).games[0]).toMatchObject({ source: "official" });
    must(await C.save(store, "u1", vote("Pizza votes, again"), g.id, clean));
    expect((await C.browse(store, {})).games[0]).toMatchObject({ source: "official" });
    expect(must(await C.review(store, g.id, "community")).game).toMatchObject({ source: "community" });
  });

  it("pre-approves a deck for tournament lineups until it changes or leaves", async () => {
    const store = memory();
    const g = await deck(store);
    const lineup = async () => (await C.lineup(store)).games.map((x) => x.slug);
    expect(await lineup()).toEqual([]);
    expect(must(await C.review(store, g.id, "preapprove")).game).toMatchObject({ preApproved: true });
    expect(await lineup()).toEqual([g.slug]);
    expect((await C.browse(store, {})).games[0]).toMatchObject({ preApproved: true });
    must(await C.save(store, "u1", vote("Pizza votes, changed"), g.id, clean));
    expect(await lineup()).toEqual([]);
    must(await C.review(store, g.id, "preapprove"));
    must(await C.review(store, g.id, "mature"));
    expect(await lineup()).toEqual([]);
    must(await C.review(store, g.id, "notmature"));
    must(await C.review(store, g.id, "preapprove"));
    must(await C.review(store, g.id, "unpreapprove"));
    expect(await lineup()).toEqual([]);
  });

  it("pre-approves only a published, non-18+ deck a room game can play", async () => {
    const store = memory();
    expect(await C.review(store, (await published(store)).id, "preapprove")).toMatchObject({ ok: false, status: 400 });
    const draft = must(await C.save(store, "u1", vote("Draft votes"))).game;
    expect(await C.review(store, draft.id, "preapprove")).toMatchObject({ ok: false, status: 400 });
  });

  it("only a published, non-18+ deck of a kind the game can deal goes in", async () => {
    const store = memory();
    const survey = await published(store);
    expect(await C.review(store, survey.id, "feature")).toMatchObject({ ok: false, status: 400 });
    const draft = must(await C.save(store, "u1", vote("Draft votes"))).game;
    expect(await C.review(store, draft.id, "feature")).toMatchObject({ ok: false, status: 400 });
    const grown = await deck(store, { ...vote("Grown votes"), mature: true });
    expect(await C.review(store, grown.id, "feature")).toMatchObject({ ok: false, status: 400 });
    expect(await picks(store)).toEqual([]);
  });

  it("marking it 18+, hiding it, its author unpublishing or changing it takes it out", async () => {
    const store = memory();
    for (const leave of [
      (id: string) => C.review(store, id, "mature"),
      (id: string) => C.review(store, id, "hide"),
      (id: string) => C.review(store, id, "remove"),
      (id: string) => C.unpublish(store, "u1", id),
      (id: string) => C.save(store, "u1", vote("Pizza votes, edited"), id, clean),
    ]) {
      const g = await deck(store);
      must(await C.review(store, g.id, "feature"));
      expect(await picks(store)).toContain(g.slug);
      must(await leave(g.id));
      expect(await picks(store)).not.toContain(g.slug);
      expect(store.rows.find((r) => r.id === g.id)!.featuredAt).toBeNull();
    }
  });

  it("a draft-missions pick carries its missions; a Say Less pick never carries its words", async () => {
    const store = memory();
    const words = Array.from({ length: 20 }, (_, i) => ({ name: `Secret word ${i + 1}`, par: 3 }));
    const hush = await deck(store, { kind: "sayless", title: "Hush deck", description: "", content: { words } });
    const missions = await deck(store, { kind: "criteria", title: "Speed run", description: "", content: { topic: "superheroes", missions: [{ title: "Fastest team", weights: [3, 0, 0, 0, 0, 0] }] } });
    must(await C.review(store, hush.id, "feature"));
    must(await C.review(store, missions.id, "feature"));
    const out = (await C.featured(store)).games;
    expect(JSON.stringify(out)).not.toContain("Secret word");
    expect(out.find((x) => x.slug === missions.slug)).toMatchObject({ kind: "criteria", content: { topic: "superheroes" } });
    expect(out.find((x) => x.slug === hush.slug)).not.toHaveProperty("content");
  });
});

describe("the AI question check", () => {
  const flag = { n: 2, problem: "wrong" as const, note: "Bravo is not a real answer." };
  const checker = (out: unknown) => { const seen: string[] = []; return { seen, check: async (kind: string) => { seen.push(kind); return out as never; } }; };

  it("checks a game when it is published and lists flagged games for admins", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    const { seen, check } = checker([flag]);
    must(await C.publish(store, clean, "u1", g.id, "public", check));
    await C.settled();
    expect(seen).toEqual(["hotair"]);
    const [row] = (await C.reviewList(store, { filter: "flagged" })).games;
    expect(row!.id).toBe(g.id);
    expect(row!.aiFlags).toEqual([flag]);
  });

  it("never blocks publishing, even when the check fails", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    const r = must(await C.publish(store, clean, "u1", g.id, "public", async () => { throw new Error("down"); }));
    await C.settled();
    expect(r.game.status).toBe("published");
    expect(store.rows[0]!.aiCheckedAt).toBeNull();
  });

  it("keeps a clean game off the flagged list", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    must(await C.publish(store, clean, "u1", g.id, "public", checker([]).check));
    await C.settled();
    expect(store.rows[0]!.aiCheckedAt).toBeInstanceOf(Date);
    expect((await C.reviewList(store, { filter: "flagged" })).games).toEqual([]);
  });

  it("drops off the list once an admin approves it", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    must(await C.publish(store, clean, "u1", g.id, "public", checker([flag]).check));
    await C.settled();
    must(await C.review(store, g.id, "approve"));
    expect((await C.reviewList(store, { filter: "flagged" })).games).toEqual([]);
  });

  it("checks an edit to a live game again, and forgets the old flags", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    must(await C.publish(store, clean, "u1", g.id, "public", checker([flag]).check));
    await C.settled();
    const again = checker([]);
    must(await C.save(store, "u1", hotair("Better answers"), g.id, clean, again.check));
    await C.settled();
    expect(again.seen).toEqual(["hotair"]);
    expect(store.rows[0]!.aiFlagCount).toBe(0);
  });

  it("ignores a result for content that changed while it ran", async () => {
    const store = memory();
    const g = must(await C.save(store, "u1", hotair())).game;
    let release!: () => void;
    const slow = async () => { await new Promise<void>((r) => (release = r)); return [flag]; };
    must(await C.publish(store, clean, "u1", g.id, "public", slow));
    must(await C.save(store, "u1", { ...hotair(), content: { surveys: Array.from({ length: 5 }, (_, s) => ({ q: `Name another ${s}`, answers: ["Alpha", "Bravo", "Charlie"] })) } }, g.id, clean));
    release();
    await C.settled();
    expect(store.rows[0]!.aiFlagCount).toBe(0);
  });
});
