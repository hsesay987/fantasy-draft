import { beforeEach, describe, expect, it, vi } from "vitest";
import { degClock, degHeadline, degPhase, loadDraft, roundOrder, saveDraft } from "./degreesBoard";

const run = (chain: string[]) => ({ a: "a", b: "b", chain, misses: 0, over: false, won: false });

describe("Six Degrees room board", () => {
  it("names the phase and times it", () => {
    const s = { round: 1, total: 5, seconds: 90, phaseAt: 1000, done: false };
    expect(degPhase({ ...s, phase: "play" })).toBe("Round 2 of 5");
    expect(degPhase({ ...s, phase: "reveal" })).toBe("Round 2 result");
    expect(degPhase({ ...s, phase: "reveal", done: true })).toBe("Final scores");
    expect(degClock({ ...s, phase: "play" })).toEqual({ deadline: 91_000, total: 90_000 });
    expect(degClock({ ...s, phase: "play", done: true })).toBeNull();
  });
  it("orders a round by links, then time, with the unfinished last", () => {
    const f = (links: number, at: number) => ({ links, at, chain: [] });
    expect(roundOrder(["A", "B", "C", "D"], { finishes: { B: f(3, 900), C: f(3, 500), D: f(2, 5000) } }).map((x) => x.name)).toEqual(["D", "C", "B", "A"]);
  });
  it("names the winner, or a tie", () => {
    expect(degHeadline({ players: ["A", "B"], points: { A: 3, B: 1 } })).toBe("A wins!");
    expect(degHeadline({ players: ["A", "B"], points: { A: 3, B: 3 } })).toBe("It's a tie!");
  });
  describe("the unfinished chain kept on the phone", () => {
    const at = { startedAt: 5, round: 0 };
    beforeEach(() => {
      const m = new Map<string, string>();
      vi.stubGlobal("sessionStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
    });
    it("comes back for the same round and player only", () => {
      saveDraft(at, "Ann", run(["a", "x"]));
      expect(loadDraft(at, "Ann", "a", "b")?.chain).toEqual(["a", "x"]);
      expect(loadDraft(at, "Bo", "a", "b")).toBeNull();
      expect(loadDraft({ ...at, round: 1 }, "Ann", "a", "b")).toBeNull();
    });
    it("is dropped when it starts elsewhere or is already finished", () => {
      saveDraft(at, "Ann", run(["z", "x"]));
      expect(loadDraft(at, "Ann", "a", "b")).toBeNull();
      saveDraft(at, "Ann", run(["a", "b"]));
      expect(loadDraft(at, "Ann", "a", "b")).toBeNull();
    });
  });
});
