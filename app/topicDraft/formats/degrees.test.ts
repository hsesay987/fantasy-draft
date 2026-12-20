import { describe, expect, it } from "vitest";
import { finish, init, lock, next, ranked, redactFor, REVEAL_MS, scoreRound, seenKeys, settle, tick, type DegreesState } from "./degrees";

const deal = (a: string, b: string) => ({ topic: "nba", a, b, best: [a, "m", b] });
const start = (players = ["Ann", "Bo", "Cy"], seconds = 60) => init({ players, deals: [deal("a", "b"), deal("c", "d")], seconds, now: 0 });
const chain = (links: number, a = "a", b = "b") => [a, ...Array.from({ length: links - 1 }, (_, i) => `x${i}`), b];

describe("Six Degrees party rules", () => {
  it("keeps a player's shortest chain and refuses one that is no shorter", () => {
    let s = finish(start(), "Ann", chain(4), 5000);
    expect(s.finishes.Ann).toMatchObject({ links: 4, at: 5000 });
    expect(finish(s, "Ann", chain(4), 6000)).toBe(s);
    expect(finish(s, "Ann", chain(5), 6000)).toBe(s);
    s = finish(s, "Ann", chain(3), 9000);
    expect(s.finishes.Ann).toMatchObject({ links: 3, at: 9000 });
    expect(s.locked).toEqual([]);
  });
  it("locks a player who finds a shortest chain, as nothing beats it", () => {
    expect(finish(start(), "Ann", chain(2), 1000).locked).toEqual(["Ann"]);
  });
  it("refuses the wrong ends, more than six links, strangers, and anything after the clock and its grace", () => {
    const s = start();
    for (const bad of [chain(3, "c", "d"), chain(7), ["a"], null, "ab"]) expect(finish(s, "Ann", bad, 1)).toBe(s);
    expect(finish(s, "Zed", chain(3), 1)).toBe(s);
    expect(finish(s, "Ann", chain(3), 61_500)).toBe(s);
    expect(finish(s, "Ann", chain(6), 61_400).finishes.Ann).toMatchObject({ links: 6, at: 60_000 });
  });
  it("scores 3 for the fastest shortest chain, 2 for matching it, 1 for any other finish, 0 for none", () => {
    const f = (links: number, at: number) => ({ links, at, chain: [] });
    expect(scoreRound(["A", "B", "C", "D"], { A: f(3, 900), B: f(3, 500), C: f(5, 100) })).toEqual({ A: 2, B: 3, C: 1, D: 0 });
    expect(scoreRound(["A", "B"], { A: f(3, 500), B: f(3, 500) })).toEqual({ A: 3, B: 3 });
    expect(scoreRound(["A", "B"], {})).toEqual({ A: 0, B: 0 });
  });
  it("ends the round once everyone here is done, and does not wait for a player who left", () => {
    let s = lock(finish(start(), "Ann", chain(3), 1000), "Ann", 1100);
    s = lock(s, "Bo", 2000);
    expect(s.phase).toBe("play");
    s = settle(s, ["Cy"], 3000);
    expect(s).toMatchObject({ phase: "reveal", points: { Ann: 3, Bo: 0, Cy: 0 } });
    expect(lock(s, "Bo", 3100)).toBe(s);
  });
  it("runs on its clocks to the end and counts every round", () => {
    let s = tick(start(), 61_499);
    expect(s.phase).toBe("play");
    s = tick(s, 61_500);
    expect(s.phase).toBe("reveal");
    s = tick(s, 61_500 + REVEAL_MS);
    expect(s).toMatchObject({ phase: "play", round: 1, finishes: {}, locked: [] });
    s = next(next(finish(s, "Bo", chain(3, "c", "d"), 100_000), 100_001), 100_002);
    expect(s.done).toBe(true);
    expect(ranked(s).map((r) => [r.name, r.place])).toEqual([["Bo", 1], ["Ann", 2], ["Cy", 2]]);
    expect(seenKeys(s)).toEqual(["dc:nba:a:b", "dc:nba:c:d"]);
  });
  it("hides the open round's answer, later pairs, and other players' chains until the result", () => {
    const s = finish(start(), "Ann", chain(3), 1000);
    const bo = redactFor(s, "Bo");
    expect(bo.deals).toEqual([{ topic: "nba", a: "a", b: "b", best: [] }]);
    expect(bo.total).toBe(2);
    expect(bo.finishes.Ann).toEqual({ links: 3, at: 1000, chain: [] });
    expect(redactFor(s, "Ann").finishes.Ann!.chain).toEqual(chain(3));
    expect(redactFor(s, null).finishes.Ann!.chain).toEqual([]);
    const shown = redactFor(next(s, 2000), "Bo");
    expect(shown.history[0]).toMatchObject({ best: ["a", "m", "b"], finishes: { Ann: { chain: chain(3) } } });
    expect(shown.deals).toHaveLength(1);
  });
  it("has nothing to play without pairs, and falls back to 90 seconds", () => {
    expect(init({ players: ["A", "B"], deals: [], now: 0 })).toMatchObject({ done: true, seconds: 90 });
    expect((start(["A"], 7) as DegreesState).seconds).toBe(90);
  });
});
