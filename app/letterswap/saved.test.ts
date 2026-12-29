import { beforeEach, describe, expect, it, vi } from "vitest";
import { savedSwap, saveSwap, shareSwap, swapStreak } from "./saved";
import type { SwapRun } from "../topicDraft/swap/run";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const won: SwapRun = { start: "cold", target: "warm", ladder: ["cold", "bold", "bald", "bard", "ward", "warm"], over: true, won: true };
const quit: SwapRun = { ...won, ladder: ["cold", "cord"], won: false };
const open: SwapRun = { ...quit, over: false };

describe("Letter Swap saved runs", () => {
  beforeEach(() => store.clear());

  it("brings back a run in progress and a finished one, and ignores anything the rules could not make", () => {
    saveSwap(1, open);
    saveSwap(2, won);
    saveSwap(4, quit);
    expect(savedSwap(1)).toEqual(open);
    expect(savedSwap(2)).toEqual(won);
    expect(savedSwap(4)).toEqual(quit);
    const bad = [
      "{", "null", "5", "{}",
      JSON.stringify({ ...open, ladder: ["cold", "card"] }), // skips a letter
      JSON.stringify({ ...open, ladder: ["bold", "cold"] }), // wrong start
      JSON.stringify({ ...open, ladder: [] }),
      JSON.stringify({ ...open, ladder: ["cold", "cord", "cold"] }),
      JSON.stringify({ ...quit, won: true }), // never reached the target
      JSON.stringify({ ...won, over: false }),
    ];
    for (const b of bad) {
      store.set("toppic:swap:3", b);
      expect(savedSwap(3), b).toBeNull();
    }
  });

  it("counts solved days in a row, and giving up ends it", () => {
    for (const d of [1, 3, 4]) saveSwap(d, won);
    expect(swapStreak(4)).toBe(2);
    expect(swapStreak(5)).toBe(2); // today not played yet
    saveSwap(5, quit);
    expect(swapStreak(5)).toBe(0);
    expect(swapStreak(7)).toBe(0);
  });

  it("shares steps and best, and no words", () => {
    expect(shareSwap(won, 4, "TopPic Letter Swap #1")).toBe("TopPic Letter Swap #1\n🟩🟩🟩🟩🟨 5 steps · best 4\ntoppic.io/letterswap");
    expect(shareSwap(quit, 4, "T")).toBe("T\n⬛ Gave up · best 4\ntoppic.io/letterswap");
  });
});
