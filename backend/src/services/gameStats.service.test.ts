import { describe, expect, it } from "vitest";
import { cleanStat, totals } from "./gameStats.service";

describe("game stats", () => {
  it("keeps well-formed stats and drops the rest", () => {
    expect(cleanStat({ game: "toprung", pool: "films", result: "win", score: 0.5 })).toEqual({ game: "toprung", pool: "films", result: "win", score: 0.5 });
    expect(cleanStat({ game: "pinpoint:films", result: "done" })).toMatchObject({ game: "pinpoint:films", score: null });
    expect(cleanStat({ game: "x", result: "win" })).toBeNull();
    expect(cleanStat({ game: "toprung", result: "maybe" })).toBeNull();
    expect(cleanStat({ game: "toprung", result: "win", score: 2 })).toBeNull();
  });

  it("totals games per kind, most played first", () => {
    const at = (d: string) => new Date(d);
    const t = totals([
      { game: "snake", result: "win", score: 0.8, createdAt: at("2026-12-01") },
      { game: "snake", result: "loss", score: 0.4, createdAt: at("2026-12-02") },
      { game: "daily:summit", result: "done", score: 1, createdAt: at("2026-12-03") },
    ]);
    expect(t[0]).toMatchObject({ game: "snake", played: 2, wins: 1, losses: 1, best: 0.8 });
    expect(t[0]!.average).toBeCloseTo(0.6);
    expect(t[1]).toMatchObject({ game: "daily:summit", played: 1, best: 1 });
  });
});
