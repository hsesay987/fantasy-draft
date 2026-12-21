import { describe, expect, it } from "vitest";
import { checkPair, dealPairs, endsFor, LEVEL_LINKS, pairKey, searchTeams, teamsOf, yearsApart, type ChainLevel } from "./deal";
import { personOf, realChain, shortestChain, type ChainGraph } from "./rules";
import { loadChain } from "./topics";

const person = (g: ChainGraph, id: string) => personOf(g, id)!;

describe("Six Degrees pairs to the player's settings", () => {
  it.each(["easy", "normal", "hard"] as ChainLevel[])("%s: right number of links, nobody twice, never the daily's", async (level) => {
    const g = await loadChain("nba");
    const pairs = dealPairs(g, { level }, 8, 11);
    expect(pairs).toHaveLength(8);
    const [few, most] = LEVEL_LINKS[level], daily = new Set(g.file.daily.map(pairKey));
    expect(new Set(pairs.flatMap((p) => [p.a, p.b])).size).toBe(16);
    for (const p of pairs) {
      expect(p.best).toEqual(shortestChain(g, p.a, p.b));
      expect(p.best.length - 1).toBeGreaterThanOrEqual(few);
      expect(p.best.length - 1).toBeLessThanOrEqual(most);
      expect(daily.has(pairKey([p.a, p.b]))).toBe(false);
      if (level === "easy") expect(yearsApart(person(g, p.a), person(g, p.b))).toBeLessThanOrEqual(0);
      if (level === "normal") expect(yearsApart(person(g, p.a), person(g, p.b))).toBeLessThanOrEqual(10);
    }
  });

  it("easy names are the best known of the normal ones", async () => {
    const g = await loadChain("film");
    const easy = endsFor(g, { level: "easy" }), normal = endsFor(g, { level: "normal" });
    expect(easy.length).toBeGreaterThanOrEqual(30);
    expect(easy).toEqual(normal.slice(0, easy.length));
  });

  it("keeps to an era: both people still playing in that year or later", async () => {
    for (const topic of ["nba", "film", "nfl", "soccer", "tv"]) {
      const g = await loadChain(topic);
      const pairs = dealPairs(g, { era: 2000 }, 5, 3);
      expect(pairs.length, topic).toBe(5);
      for (const p of pairs) for (const id of [p.a, p.b]) expect(person(g, id)[3], topic).toBeGreaterThanOrEqual(2000);
    }
  });

  it("keeps to one team, reaching past the well-known list", async () => {
    const g = await loadChain("nfl");
    expect(teamsOf(g).length).toBeGreaterThan(20);
    expect(searchTeams(g, "bears")).toContain("Chicago Bears");
    const t = g.file.teams.indexOf("Chicago Bears");
    const pairs = dealPairs(g, { team: "Chicago Bears" }, 8, 5);
    expect(pairs).toHaveLength(8);
    for (const p of pairs) for (const id of [p.a, p.b]) expect(g.groupsOf[g.at.get(id)!]!.some((i) => g.file.groups[i]![0] === t)).toBe(true);
    expect(teamsOf(await loadChain("film"))).toEqual([]);
    expect(endsFor(g, { team: "Nowhere FC" })).toEqual([]);
  });

  it("deals the same pairs for the same seed, and played pairs only when nothing else is left", async () => {
    const g = await loadChain("soccer");
    const first = dealPairs(g, {}, 5, 9);
    expect(dealPairs(g, {}, 5, 9)).toEqual(first);
    const played = new Set(first.map((p) => pairKey([p.a, p.b])));
    expect(dealPairs(g, {}, 5, 9, (k) => played.has(k)).some((p) => played.has(pairKey([p.a, p.b])))).toBe(false);
  });

  it("checks a typed pair", async () => {
    const g = await loadChain("nba");
    const [a, b] = g.file.daily[0]!;
    const ok = checkPair(g, a, b, 6);
    expect("best" in ok && realChain(g, [a, b], ok.best, 6)).toBe(true);
    expect(checkPair(g, a, a, 6)).toEqual({ error: "Pick two different people" });
    expect(checkPair(g, a, "nobody", 6)).toEqual({ error: "Pick both people from the list" });
    const mate = shortestChain(g, a, b)![1]!;
    expect("error" in checkPair(g, a, mate, 6) && checkPair(g, a, mate, 6)).toMatchObject({ error: expect.stringContaining("linked directly") });
    expect(checkPair(g, a, b, 1)).toMatchObject({ error: expect.stringContaining("within 1 links") });
  });

  it("the daily from day 7 on keeps to the Normal rules, without repeats", async () => {
    for (const topic of ["nba", "film", "nfl", "soccer", "tv"]) {
      const g = await loadChain(topic), known = new Set(g.file.known);
      expect(g.file.daily).toHaveLength(365);
      expect(new Set(g.file.daily.map(pairKey)).size, topic).toBe(365);
      for (const [a, b] of g.file.daily.slice(6)) {
        const links = shortestChain(g, a, b)!.length - 1;
        expect(links >= 2 && links <= 3, `${topic} ${a} ${b}`).toBe(true);
        expect(known.has(a) && known.has(b), topic).toBe(true);
        expect(yearsApart(person(g, a), person(g, b)), topic).toBeLessThanOrEqual(10);
      }
    }
  });
});
