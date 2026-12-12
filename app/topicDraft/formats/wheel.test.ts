import { describe, it, expect } from "vitest";
import { fits, landings, offerFor, spinKeysFor, spinLanding, valuesOf, landingLabel } from "./wheel";
import { getCatalog } from "../catalogs";

const nba = getCatalog("nba");
const nfl = getCatalog("nfl");
const cartoons = getCatalog("cartoons");
const byName = (name: string) => nba.find((i) => i.name === name)!;

describe("spin wheel", () => {
  it("finds the keys each pool can spin on", () => {
    expect(spinKeysFor(nba)).toEqual(["era", "team", "position"]);
    expect(spinKeysFor(nfl)).toEqual(expect.arrayContaining(["era", "team", "position"]));
    expect(spinKeysFor(cartoons)).toEqual(["show"]);
  });

  it("uses real NBA stints for era and team together", () => {
    const mj = byName("Michael Jordan");
    expect(valuesOf(mj, "team")).toEqual(["Chicago Bulls", "Washington Wizards"]);
    expect(fits(mj, { era: "1990s", team: "Chicago Bulls" }, ["era", "team"])).toBe(true);
    expect(fits(mj, { era: "2000s", team: "Washington Wizards" }, ["era", "team"])).toBe(true);
    // He played in the 2000s and for the Bulls, but never for the Bulls in the 2000s.
    expect(fits(mj, { era: "2000s", team: "Chicago Bulls" }, ["era", "team"])).toBe(false);
  });

  it("only lands on slices that have players, preferring a real choice", () => {
    const on = ["era", "team"] as const;
    let seed = 7;
    for (let n = 0; n < 40; n++) {
      const [l, s] = spinLanding(nba, [...on], seed);
      seed = s;
      expect(l).not.toBeNull();
      expect(nba.filter((i) => fits(i, l!, [...on])).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("a respin keeps what it is told to keep and never lands in the same place", () => {
    const on: ("era" | "team")[] = ["era", "team"];
    const [first, s] = spinLanding(nba, on, 3);
    const [again] = spinLanding(nba, on, s, { keep: { era: first!.era }, not: first! });
    expect(again!.era).toBe(first!.era);
    expect(again!.team).not.toBe(first!.team);
  });

  it("returns null when nothing fits what a respin keeps", () => {
    const one = [byName("Michael Jordan")];
    const [l] = spinLanding(one, ["era", "team"], 1, { keep: { era: "1980s", team: "Chicago Bulls" }, not: { era: "1980s", team: "Chicago Bulls" } });
    expect(l).toBeNull();
  });

  it("offers only items that fit the landing, capped at 12", () => {
    const [offer] = offerFor(nba, { team: "Los Angeles Lakers" }, ["team"], 9);
    expect(offer.length).toBe(12);
    for (const id of offer) expect(valuesOf(nba.find((i) => i.id === id)!, "team")).toContain("Los Angeles Lakers");
  });

  it("counts each item once per landing", () => {
    const shaq = byName("Shaquille O'Neal");
    // Two Miami stints overlap the 2000s; still one 2000s/Heat entry.
    const ls = landings([shaq], ["era", "team"]);
    expect(ls.filter((x) => x.landing.team === "Miami Heat" && x.landing.era === "2000s")).toEqual([{ landing: { era: "2000s", team: "Miami Heat" }, count: 1 }]);
    expect(landingLabel({ era: "2000s", team: "Miami Heat" }, ["era", "team"])).toBe("2000s · Miami Heat");
  });
});
