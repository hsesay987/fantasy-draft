import { beforeEach, describe, expect, it, vi } from "vitest";
import { chainStreak, dateOf, savedChain, saveChain, shareChain } from "./saved";
import type { ChainRun } from "../topicDraft/chain/rules";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const won: ChainRun = { a: "a", b: "d", chain: ["a", "b", "c", "d"], misses: 2, over: true, won: true };
const quit: ChainRun = { a: "a", b: "d", chain: ["a", "b"], misses: 1, over: true, won: false };
const open: ChainRun = { ...quit, over: false };

describe("Daisy Chain saved runs", () => {
  beforeEach(() => store.clear());

  it("brings back a run in progress and a finished one, and ignores junk", () => {
    saveChain("nba", 1, open);
    saveChain("nba", 2, won);
    expect(savedChain("nba", 1)).toEqual(open);
    expect(savedChain("nba", 2)).toEqual(won);
    for (const bad of ["{", "null", "5", "{}", JSON.stringify({ ...open, won: true }), JSON.stringify({ ...won, chain: ["x"] }), JSON.stringify({ ...won, over: false }), JSON.stringify({ ...open, misses: "2" })]) {
      store.set("toppic:chain:nba:3", bad);
      expect(savedChain("nba", 3), bad).toBeNull();
    }
  });

  it("counts solved days in a row, and giving up ends it", () => {
    for (const d of [1, 3, 4]) saveChain("nba", d, won);
    expect(chainStreak("nba", 4)).toBe(2);
    expect(chainStreak("nba", 5)).toBe(2); // today not played yet
    saveChain("nba", 5, open);
    expect(chainStreak("nba", 5)).toBe(2);
    saveChain("nba", 5, quit);
    expect(chainStreak("nba", 5)).toBe(0);
    expect(chainStreak("nba", 7)).toBe(0);
  });

  it("shares links, best and misses, and no names", () => {
    expect(shareChain(won, 3, "T")).toBe("T\n🌼🌼🌼 3 links · best 3\n2 misses\ntoppic.io/daisychain");
    expect(shareChain(quit, 3, "T")).toBe("T\n🥀 Gave up · best 3\n1 miss\ntoppic.io/daisychain");
  });

  it("files a puzzle under its own date", () => {
    expect(dateOf(1)).toBe("2026-12-20");
    expect(dateOf(13)).toBe("2027-01-01");
  });
});
