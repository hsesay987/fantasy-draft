import { describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { createRoom, joinRoom, playedRecord, sanitizeSetup, setGame, setListing, snapshot, startRoom, startTournament } from "./playRooms";
import { isCustomDeckPool, loadCustomDeck } from "./customDeck";
import type { CustomStore, Row } from "./customGames.service";
import type { SetupCustom } from "../shared/topicDraft/custom";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
const POOL = "custom:abcd2345";
const dodgeDeck: SetupCustom = { slug: "abcd2345", title: "Office lists", categories: Array.from({ length: 12 }, (_, i) => `Office thing ${i + 1}`) };
const sayDeck: SetupCustom = { slug: "abcd2345", title: "Our words", words: Array.from({ length: 30 }, (_, i) => ({ name: `Zebrafish${i + 1}`, par: 3 })) };

function seated(setup: unknown, custom?: SetupCustom) {
  const made = createRoom(setup, "Ann", undefined, custom) as Made;
  const bob = (joinRoom(made.room.code, "Bob") as Made).seat.token;
  const cat = (joinRoom(made.room.code, "Cat") as Made).seat.token;
  return { r: made.room, ann: made.seat.token, bob, cat };
}

const row = (over: Partial<Row>): Row => ({
  id: "g1", slug: "abcd2345", authorId: "u1", authorName: "Ann", kind: "dodge", title: "Office lists", description: "",
  content: { categories: dodgeDeck.categories }, status: "published", visibility: "public", plays: 0, likes: 0, dislikes: 0, reports: 0,
  updatedAt: new Date(), publishedAt: new Date(), ...over,
});
const storeWith = (r: Row | null) => ({ bySlug: async () => r }) as unknown as CustomStore;

describe("community decks in rooms", () => {
  it("accepts a custom pool only for the deck games and the draft games", () => {
    expect(isCustomDeckPool("dodge", POOL)).toBe(true);
    expect(isCustomDeckPool("snake", POOL)).toBe(true);
    expect(isCustomDeckPool("position", POOL)).toBe(false);
    expect(isCustomDeckPool("dodge", "custom:../x")).toBe(false);
    expect(sanitizeSetup({ format: "dodge", pool: POOL, pools: [POOL] })?.pool).toBe(POOL);
    expect(sanitizeSetup({ format: "snake", pool: POOL, mission: { id: "lens-1" } })?.pool).toBe(POOL);
    expect(sanitizeSetup({ format: "position", pool: POOL })).toBeNull();
  });

  it("loads only a published deck of the right kind", async () => {
    expect(await loadCustomDeck(storeWith(row({})), "dodge", POOL)).toMatchObject({ ok: true, custom: { title: "Office lists" } });
    expect(await loadCustomDeck(storeWith(row({ status: "draft" })), "dodge", POOL)).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(null), "dodge", POOL)).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(row({ kind: "vote" })), "dodge", POOL)).toEqual({ ok: false, error: "That community deck is for a different game" });
  });

  it("lets the author play their own unpublished deck, and nobody else", async () => {
    const draft = row({ status: "draft", publishedAt: null });
    expect(await loadCustomDeck(storeWith(draft), "dodge", POOL, "u1")).toMatchObject({ ok: true, custom: { title: "Office lists", unpublished: true } });
    expect(await loadCustomDeck(storeWith(draft), "dodge", POOL, "u2")).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(draft), "dodge", POOL)).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(row({ status: "hidden" })), "dodge", POOL, "u1")).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(row({})), "dodge", POOL, "u1")).toMatchObject({ ok: true, custom: { title: "Office lists" } });
    expect((await loadCustomDeck(storeWith(row({})), "dodge", POOL, "u1") as { custom: SetupCustom }).custom.unpublished).toBeUndefined();
  });

  it("keeps unpublished decks out of public rooms", () => {
    const setup = { format: "dodge", pool: POOL };
    const mine = { ...dodgeDeck, unpublished: true as const };
    expect(createRoom(setup, "Ann", undefined, mine, {}, { isPublic: true })).toEqual({ error: "A deck you haven't published can only be played in a private room." });
    const made = createRoom(setup, "Ann", undefined, mine) as Made;
    expect(setListing(made.room, made.seat.token, { public: true })).toEqual({ error: "A deck you haven't published can only be played in a private room." });
    const open = createRoom({ format: "dodge", pool: POOL }, "Bo", undefined, dodgeDeck, {}, { isPublic: true }) as Made;
    expect(setGame(open.room, open.seat.token, setup, undefined, mine)).toEqual({ error: "A deck you haven't published can only be played in a private room." });
  });

  it("names a community deck in the room's history of games", () => {
    const { r } = seated({ format: "dodge", pool: POOL, pools: [POOL] }, dodgeDeck);
    expect(playedRecord(r.setup!)).toMatchObject({ format: "dodge", pool: POOL, deck: "Office lists", winner: null });
    const plain = seated({ format: "dodge", pool: "food", pools: ["food"] }).r;
    expect(playedRecord(plain.setup!)).not.toHaveProperty("deck");
  });

  it("refuses a custom pool with no deck loaded", () => {
    const { r, ann } = seated(null);
    expect(setGame(r, ann, { format: "dodge", pool: POOL, pools: [POOL] })).toEqual({ error: "That community deck isn't published" });
    expect(r.setup).toBeNull();
  });

  it("deals the deck's categories and names the game after it", () => {
    const { r, ann } = seated(null);
    expect(setGame(r, ann, { format: "dodge", pool: POOL, pools: [POOL] }, undefined, dodgeDeck)).toEqual({ ok: true });
    expect(r.setup!.mission.title).toContain("Office lists");
    expect(startRoom(r, ann)).toEqual({ ok: true });
    const cats = (r.state as unknown as { categories: string[] }).categories;
    expect(cats.every((c) => dodgeDeck.categories!.includes(c))).toBe(true);
  });

  it("never sends custom Say Less words to a phone", () => {
    const { r, ann, bob } = seated({ format: "sayless", pool: POOL, pools: [POOL] }, sayDeck);
    expect(startRoom(r, ann)).toEqual({ ok: true });
    for (const tok of [ann, bob, null]) {
      const s = snapshot(r, tok) as unknown as { setup: { custom?: SetupCustom } };
      expect(s.setup.custom?.title).toBe("Our words");
      expect(s.setup.custom?.words).toBeUndefined();
      const leaked = sayDeck.words!.filter((w) => JSON.stringify(s.setup).includes(w.name));
      expect(leaked).toEqual([]);
    }
  });

  it("lets a planned tournament game play one community deck, alone and only in a game that takes decks", () => {
    const { r, ann } = seated(null);
    expect(startTournament(r, ann, [{ format: "dodge", pools: [POOL] }, "insync"])).toEqual({ ok: true });
    expect(r.tournament?.topics).toEqual([[POOL], null]);
    expect(startTournament(r, ann, [{ format: "dodge", pools: [POOL, "food"] }, "insync"])).toMatchObject({ error: expect.stringContaining("alone") });
    expect(startTournament(r, ann, [{ format: "imposter", pools: [POOL] }, "insync"])).toMatchObject({ error: expect.any(String) });
  });
});

describe("batch 2: boards and questions in rooms", () => {
  const board = Array.from({ length: 4 }, (_, c) => ({ name: `Office cat ${c + 1}`, clues: Array.from({ length: 4 }, (_, q) => ({ q: `Office Q${c}-${q}?`, right: `Secretanswer${c}${q}`, wrong: [`Wa${c}${q}`, `Wb${c}${q}`, `Wc${c}${q}`] })) }));
  const boardRow = row({ kind: "summit", title: "Office board", content: { categories: board } });
  const npatRow = row({ kind: "npat", title: "Office NPAT", content: { questions: Array.from({ length: 8 }, (_, i) => `Office question ${i + 1}`) } });

  it("accepts a custom pool for Party Trivia, Top Rung and NPAT", () => {
    for (const f of ["partytrivia", "toprung", "npat"] as const) expect(isCustomDeckPool(f, POOL)).toBe(true);
    // A community NPAT deck always plays in question style, and keeps its pool.
    const s = sanitizeSetup({ format: "npat", pool: POOL, pools: [POOL], opts: { npatStyle: "dig" } });
    expect(s).toMatchObject({ pool: POOL, opts: { npatStyle: "question" } });
  });

  it("loads a Summit board for Party Trivia and Top Rung, and its questions as the room's quiz", async () => {
    for (const f of ["partytrivia", "toprung"] as const) {
      const r = await loadCustomDeck(storeWith(boardRow), f, POOL);
      expect(r).toMatchObject({ ok: true, custom: { slug: "abcd2345", title: "Office board" } });
      expect((r as { quiz?: { categories: unknown[] } }).quiz?.categories).toHaveLength(4);
    }
    expect(await loadCustomDeck(storeWith(npatRow), "toprung", POOL)).toEqual({ ok: false, error: "That community deck is for a different game" });
    expect(await loadCustomDeck(storeWith(npatRow), "npat", POOL)).toMatchObject({ ok: true, custom: { questions: expect.arrayContaining(["Office question 8"]) } });
  });

  it("climbs a board in Top Rung without sending answers to anyone", async () => {
    const loaded = await loadCustomDeck(storeWith(boardRow), "toprung", POOL) as { custom: SetupCustom; quiz: { categories: typeof board } };
    const made = createRoom({ format: "toprung", pool: POOL, pools: [POOL] }, "Ann", loaded.quiz, loaded.custom) as Made;
    const bob = (joinRoom(made.room.code, "Bob") as Made).seat.token;
    expect(made.room.setup!.mission.title).toContain("Office board");
    expect(startRoom(made.room, made.seat.token)).toEqual({ ok: true });
    for (const tok of [made.seat.token, bob, null]) {
      const json = JSON.stringify(snapshot(made.room, tok));
      // The right answer shows only as one of the four options: never marked, and later rungs never go out.
      expect(json).not.toMatch(/"(answer|right)":"Secretanswer/);
      expect(json.match(/Office Q\d-\d\?/g) ?? []).toHaveLength(1);
    }
  });

  it("plays Party Trivia from the board's questions only", async () => {
    const loaded = await loadCustomDeck(storeWith(boardRow), "partytrivia", POOL) as { custom: SetupCustom; quiz: { categories: typeof board } };
    const { r, ann } = seated(null);
    expect(setGame(r, ann, { format: "partytrivia", pool: POOL, pools: [POOL], opts: { teamSize: 10 } }, loaded.quiz, loaded.custom)).toEqual({ ok: true });
    expect(startRoom(r, ann)).toEqual({ ok: true });
    const qs = (r.state as unknown as { questions: { q: string }[] }).questions;
    expect(qs.length).toBeGreaterThan(0);
    expect(qs.every((q) => q.q.startsWith("Office Q"))).toBe(true);
  });

  it("asks a community NPAT deck's questions", async () => {
    const loaded = await loadCustomDeck(storeWith(npatRow), "npat", POOL) as { custom: SetupCustom };
    const { r, ann } = seated({ format: "npat", pool: POOL, pools: [POOL], opts: { npatStyle: "question" } }, loaded.custom);
    expect(r.setup!.mission.title).toContain("Office NPAT");
    expect(startRoom(r, ann)).toEqual({ ok: true });
    const cats = (r.state as unknown as { categories: string[] }).categories;
    expect(cats.length).toBeGreaterThan(0);
    expect(cats.every((c) => c.startsWith("Office question"))).toBe(true);
  });
});

describe("batch 3: community draft missions in rooms", () => {
  it("keeps a mission's own weights for the topic's stats, and drops unknown ones", () => {
    const s = sanitizeSetup({ format: "snake", pool: "superheroes", mission: { id: "cm-0", title: "Survive the all-hands", blurb: "Sit still.", weights: { intellect: 3, durability: 3, speed: 2, sneaky: 9 } } });
    expect(s?.mission).toMatchObject({ id: "cm-0", title: "Survive the all-hands", weights: { intellect: 3, durability: 3, speed: 2 } });
    expect(s?.mission.weights).not.toHaveProperty("sneaky");
  });
});


describe("community draft pools in rooms", () => {
  const draftContent = {
    noun: "Ninja", stats: ["Chakra", "Speed"],
    items: Array.from({ length: 8 }, (_, i) => ({ name: `Ninja ${i + 1}`, values: [20 + i * 9, 90 - i * 8] })),
    lenses: [{ title: "Strongest", weights: [3, 1] }, { title: "Fastest", weights: [0, 3] }],
  };
  const draftRow = row({ kind: "draft", title: "Naruto pool", content: draftContent });
  async function deck() {
    const r = await loadCustomDeck(storeWith(draftRow), "snake", POOL);
    if (!r.ok) throw new Error(r.error);
    return r.custom;
  }

  it("loads a draft pool for the draft games only", async () => {
    expect((await deck()).draft!.items).toHaveLength(8);
    expect(await loadCustomDeck(storeWith(draftRow), "dodge", POOL)).toEqual({ ok: false, error: "That community deck is for a different game" });
    expect(await loadCustomDeck(storeWith(row({})), "snake", POOL)).toEqual({ ok: false, error: "That community deck is for a different game" });
  });

  it("plays the server's things with the lens the host asked for", async () => {
    const sent = { name: "Fake", stats: { c0: 100 } };
    const made = createRoom({ format: "snake", pool: POOL, mission: { id: "lens-1" }, opts: { customItems: [sent] } }, "Ann", undefined, await deck()) as Made;
    const s = made.room.setup!;
    expect(s.opts.customItems.map((i) => i.name)).toEqual(draftContent.items.map((i) => i.name));
    expect(s.mission.title).toBe("Fastest");
    expect(Object.keys(s.mission.weights).length).toBeGreaterThan(0);
    expect(s.custom?.title).toBe("Naruto pool");
  });

  it("falls back to the first lens when the asked one is unknown", async () => {
    const made = createRoom({ format: "snake", pool: POOL, mission: { id: "lens-9" } }, "Ann", undefined, await deck()) as Made;
    expect(made.room.setup!.mission.title).toBe("Strongest");
  });

  it("needs the loaded pool", () => {
    expect(createRoom({ format: "snake", pool: POOL }, "Ann")).toEqual({ error: "That community deck isn't published" });
  });

  it("sizes teams when the host starts, and refuses too many players", async () => {
    const { r, ann } = seated({ format: "snake", pool: POOL, mission: { id: "lens-0" } }, await deck());
    expect(startRoom(r, ann)).toEqual({ ok: true });
    expect(r.setup!.opts.teamSize).toBe(2);
    expect(r.state).toBeTruthy();

    const big = seated({ format: "snake", pool: POOL, mission: { id: "lens-0" } }, await deck());
    joinRoom(big.r.code, "Dan");
    joinRoom(big.r.code, "Eve");
    expect(startRoom(big.r, big.ann)).toEqual({ error: "This pool has 8 things: up to 4 players" });
    expect(big.r.status).toBe("lobby");
  });

  it("re-sizes for a different number of players on a new game", async () => {
    const made = createRoom({ format: "auction", pool: POOL, mission: { id: "lens-0" } }, "Ann", undefined, await deck()) as Made;
    joinRoom(made.room.code, "Bob");
    expect(startRoom(made.room, made.seat.token)).toEqual({ ok: true });
    expect(made.room.setup!.opts.teamSize).toBe(4);
    expect(made.room.setup!.opts.budget).toBe(20);
  });
});
