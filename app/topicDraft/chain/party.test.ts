import { describe, expect, it } from "vitest";
import { dealChains, dealMixed, PARTY_LINKS } from "./party";
import { realChain, shortestChain } from "./rules";
import { loadChain } from "./topics";

describe("Six Degrees party pairs", () => {
  it("deals different pairs two or three links apart, never one of the daily's, seen ones last", async () => {
    const g = await loadChain("nba");
    const deals = dealChains("nba", g, 8, [], 7);
    expect(deals).toHaveLength(8);
    expect(new Set(deals.map((d) => d.a + d.b)).size).toBe(8);
    const daily = new Set(g.file.daily.map((p) => p.join()));
    for (const d of deals) {
      expect([2, 3]).toContain(d.best.length - 1);
      expect(d.best).toEqual(shortestChain(g, d.a, d.b));
      expect(realChain(g, [d.a, d.b], d.best, PARTY_LINKS)).toBe(true);
      expect(daily.has([d.a, d.b].join())).toBe(false);
    }
    const again = dealChains("nba", g, 8, deals.map((d) => `dc:nba:${d.a}:${d.b}`), 7);
    expect(again.filter((d) => deals.some((x) => x.a === d.a && x.b === d.b))).toEqual([]);
  });

  it("takes turns between topics when a room picks more than one", async () => {
    const nba = await loadChain("nba"), film = await loadChain("film");
    const deals = dealMixed([{ topic: "nba", g: nba }, { topic: "film", g: film }], 5, [], 3);
    expect(deals.map((d) => d.topic)).toEqual(["nba", "film", "nba", "film", "nba"]);
    for (const d of deals) expect(d.best).toEqual(shortestChain(d.topic === "nba" ? nba : film, d.a, d.b));
    expect(dealMixed([{ topic: "film", g: film }], 3, [], 3)).toEqual(dealChains("film", film, 3, [], 3));
  });
});
