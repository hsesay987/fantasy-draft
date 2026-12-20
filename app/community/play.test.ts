import { beforeEach, describe, expect, it, vi } from "vitest";
import { lensOf, localCommunityGame, nextUp, playedSlugs, rememberPlayed, roomDraftSetup, slugOfPool } from "./play";
import type { CustomGameData } from "../topicDraft/custom";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

const draft: CustomGameData = {
  kind: "draft", title: "Snacks", description: "",
  content: { noun: "Snacks", stats: ["Crunch", "Salt"], items: Array.from({ length: 12 }, (_, i) => ({ name: `Snack ${i}`, values: [i, 50] })), lenses: [{ title: "Crunchiest", weights: [3, 0] }, { title: "Saltiest", weights: [0, 3] }] },
};

describe("community play", () => {
  beforeEach(() => store.clear());

  it("reads a pool's slug and a mission's lens", () => {
    expect(slugOfPool("custom:abc")).toBe("abc");
    expect(slugOfPool("nba")).toBeNull();
    expect([lensOf("lens-2"), lensOf("custom")]).toEqual([2, 0]);
  });

  it("starts the same pool as another game, with the same players and chosen lens", () => {
    const s = localCommunityGame(draft, "abc", { format: "auction", players: ["A", "AI 1"], aiPlayers: ["AI 1"], lens: 1 });
    expect(s).toMatchObject({ format: "auction", pool: "custom:abc", players: ["A", "AI 1"], aiPlayers: ["AI 1"], mission: { id: "lens-1", title: "Saltiest" } });
    expect(s.opts.customItems).toHaveLength(12);
  });

  it("names the pool for a room and sends none of its contents", () => {
    expect(roomDraftSetup("abc", "snake", 1)).toEqual({ format: "snake", pool: "custom:abc", pools: ["custom:abc"], mission: { id: "lens-1" }, mystery: false, opts: {} });
  });

  it("offers unplayed games of the same kind first, and never this one", () => {
    const g = (slug: string, kind: string) => ({ slug, kind });
    const all = [g("now", "draft"), g("old", "draft"), g("vote", "vote"), g("new", "draft"), g("new", "draft")];
    expect(nextUp(all, { slug: "now", kind: "draft" }, ["old"]).map((x) => x.slug)).toEqual(["new", "vote", "old"]);
    expect(nextUp(all, { slug: "now", kind: "draft" }, [], 1)).toHaveLength(1);
  });

  it("remembers what was played, newest first, and survives junk", () => {
    for (const s of ["a", "b", "a"]) rememberPlayed(s);
    expect(playedSlugs()).toEqual(["a", "b"]);
    store.set("toppic:community-played", "{");
    expect(playedSlugs()).toEqual([]);
  });
});
