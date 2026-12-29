import { describe, expect, it } from "vitest";
import { SWAP_START, swapDate, swapDay } from "./day";
import { backTo, bestLadder, dailySwap, fairPair, giveUp, isPuzzleWord, practiceSwap, scoreLadder, startSwap, stepsOf, takeBack, tryWord, type SwapRun } from "./rules";
import { ACCEPTED, DAILY } from "./words";

const pair: [string, string] = ["cold", "warm"];
const play = (words: string[], r: SwapRun = startSwap(pair)) => words.reduce((run, w) => tryWord(run, w).run, r);
const best = ["cold", "cord", "card", "ward", "warm"];

/** A ladder of accepted words with this many steps that never touches the target. */
function wander(steps: number): string[] {
  const words = ACCEPTED.split(" ");
  const go = (path: string[]): string[] | null => {
    if (path.length === steps + 1) return path;
    for (const w of words) if (w !== pair[1] && !path.includes(w) && [...w].filter((c, i) => c !== path.at(-1)![i]).length === 1) { const p = go([...path, w]); if (p) return p; }
    return null;
  };
  return go([pair[0]])!;
}

describe("Letter Swap rules", () => {
  it("takes a real word one letter away, and says why it refuses the rest", () => {
    const r = startSwap(pair);
    expect(tryWord(r, "cord").result).toBe("added");
    for (const [word, why] of [["card", "notone"], ["cxld", "notword"], ["cold", "same"]] as const) {
      expect(tryWord(r, word)).toEqual({ run: r, result: why });
    }
    expect(tryWord(play(["cord"]), "cold").result).toBe("repeat");
    expect(tryWord(startSwap(["ship", "warm"]), "shit").result).toBe("notword"); // blocked words read as non-words
  });

  it("is won on the target, and then nothing moves", () => {
    const r = play(best.slice(1));
    expect(r).toMatchObject({ won: true, over: true });
    expect(stepsOf(r)).toBe(4);
    expect(tryWord(play(best.slice(1, 4)), "warm").result).toBe("won");
    expect(tryWord(r, "worm").result).toBe("over");
    expect(backTo(r, 1)).toBe(r);
    expect(takeBack(r)).toBe(r);
    expect(giveUp(r)).toBe(r);
  });

  it("holds 20 steps", () => {
    const words = wander(21), r = play(words.slice(1, 21));
    expect(stepsOf(r)).toBe(20);
    expect(tryWord(r, words[21]!)).toEqual({ run: r, result: "full" });
  });

  it("goes back for free", () => {
    const r = play(["cord", "card"]);
    expect(backTo(r, 1).ladder).toEqual(["cold", "cord"]);
    expect(takeBack(r).ladder).toEqual(["cold", "cord"]);
    const first = startSwap(pair);
    expect(takeBack(first)).toBe(first);
    expect(giveUp(r)).toMatchObject({ over: true, won: false });
  });

  it("scores a ladder against the best, and refuses one the rules could not make", () => {
    expect(bestLadder("cold", "warm")).toHaveLength(5);
    expect(scoreLadder(pair, best)).toBe(1);
    expect(scoreLadder(pair, ["cold", "cord", "word", "ward", "warm"])).toBe(1);
    expect(scoreLadder(pair, ["cold", "bold", "bald", "bard", "ward", "warm"])).toBe(0.8);
    const bad: unknown[] = [["cold", "warm"], ["cold", "cord", "cold", "cord", "card", "ward", "warm"], ["cord", "card", "ward", "warm"], best.slice(0, 4), ["cold", "cxld", "cold"], wander(21), null, "cold", [1, 2], []];
    for (const l of bad) expect(scoreLadder(pair, l), JSON.stringify(l)).toBeNull();
  });

  it("only sets fair daily pairs", () => {
    for (const [a, b] of DAILY) {
      expect(fairPair(a, b), `${a}-${b}`).toBe(true);
      const l = bestLadder(a, b)!;
      expect(l.length - 1).toBeGreaterThanOrEqual(4);
      expect(l.length - 1).toBeLessThanOrEqual(6);
      expect(l.every(isPuzzleWord)).toBe(true);
    }
    expect(fairPair("cold", "cord")).toBe(false);
  });

  it("deals fair practice pairs, never the one just played", () => {
    let s = 7;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let last: [string, string] = pair;
    for (let i = 0; i < 50; i++) {
      const next = practiceSwap(rand, last);
      expect(fairPair(...next), next.join("-")).toBe(true);
      expect(next).not.toEqual(last);
      last = next;
    }
    // The same dice as last time still give a new pair.
    s = 7; const a = practiceSwap(rand); s = 7;
    expect(practiceSwap(rand, a)).not.toEqual(a);
  });

  it("counts days from the launch, and walks the list round", () => {
    expect(swapDay(SWAP_START)).toBe(1);
    expect(swapDay(SWAP_START - 86_400_000)).toBe(1);
    expect(swapDay(SWAP_START + 86_400_000 * 2 - 1)).toBe(2);
    expect(Date.parse(swapDate(1))).toBe(SWAP_START);
    expect(dailySwap(1)).toEqual(pair);
    expect(dailySwap(DAILY.length + 1)).toEqual(pair);
  });
});
