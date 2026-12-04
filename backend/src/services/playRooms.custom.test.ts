import { describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { createRoom, joinRoom, sanitizeSetup, setGame, snapshot, startRoom, startTournament } from "./playRooms";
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
  it("accepts a custom pool only for the four deck games", () => {
    expect(isCustomDeckPool("dodge", POOL)).toBe(true);
    expect(isCustomDeckPool("snake", POOL)).toBe(false);
    expect(isCustomDeckPool("dodge", "custom:../x")).toBe(false);
    expect(sanitizeSetup({ format: "dodge", pool: POOL, pools: [POOL] })?.pool).toBe(POOL);
    expect(sanitizeSetup({ format: "snake", pool: POOL })).toBeNull();
  });

  it("loads only a published deck of the right kind", async () => {
    expect(await loadCustomDeck(storeWith(row({})), "dodge", POOL)).toMatchObject({ ok: true, custom: { title: "Office lists" } });
    expect(await loadCustomDeck(storeWith(row({ status: "draft" })), "dodge", POOL)).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(null), "dodge", POOL)).toEqual({ ok: false, error: "That community deck isn't published" });
    expect(await loadCustomDeck(storeWith(row({ kind: "vote" })), "dodge", POOL)).toEqual({ ok: false, error: "That community deck is for a different game" });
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

  it("keeps custom decks out of tournament plans", () => {
    const { r, ann } = seated(null);
    expect(startTournament(r, ann, [{ format: "dodge", pools: [POOL] }])).toMatchObject({ error: expect.any(String) });
  });
});
