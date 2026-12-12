import { describe, it, expect } from "vitest";
import { init, pick, reroll, auto } from "./spin";
import { fits, UNLIMITED } from "./wheel";
import { turnPlayer } from "../engine";
import { getCatalog } from "../catalogs";
import type { Config } from "../types";

const pool = getCatalog("superheroes");
const cfg: Config = { teamSize: 3, players: ["A", "B"], order: "snake", timerSeconds: null, bans: [], roles: [], noDupUniverse: false, powerCap: null, scenario: "x", filters: { universes: [] } };

describe("spin draft", () => {
  it("offers N distinct valid options and only accepts those", () => {
    const s = init(cfg, pool, 3, 1, 5);
    expect(s.offer.length).toBe(3);
    expect(new Set(s.offer).size).toBe(3);
    const outside = pool.find((i) => !s.offer.includes(i.id))!.id;
    expect(pick(s, outside)).toBe(s);
    const t = pick(s, s.offer[0]!);
    expect(t.draft.picks.length).toBe(1);
    expect(t.offer).not.toContain(s.offer[0]);
  });

  it("reroll costs a token, changes the offer and can't go negative", () => {
    let s = init(cfg, pool, 3, 1, 5);
    const first = s.offer;
    const p = turnPlayer(s.draft);
    s = reroll(s);
    expect(s.offer).not.toEqual(first);
    expect(s.rerolls[p]).toBe(0);
    expect(reroll(s)).toBe(s);
  });

  it("auto plays a full draft with unique picks and an empty offer at the end", () => {
    let s = init(cfg, pool, 3, 1, 11);
    let guard = 0;
    while (!s.draft.done && guard++ < 50) s = auto(s);
    expect(s.draft.done).toBe(true);
    expect(s.draft.picks.length).toBe(6);
    expect(new Set(s.draft.picks.map((p) => p.itemId)).size).toBe(6);
    expect(s.offer).toEqual([]);
  });

  it("respects roles: role-required picks stay valid", () => {
    let s = init({ ...cfg, roles: ["a", "b", "c"] }, pool, 3, 0, 2);
    let guard = 0;
    while (!s.draft.done && guard++ < 50) s = auto(s);
    expect(s.draft.done).toBe(true);
    for (const p of ["A", "B"]) expect(s.draft.picks.filter((x) => x.player === p).map((x) => x.role).sort()).toEqual(["a", "b", "c"]);
  });
});

describe("spin draft on the wheel", () => {
  const nba = getCatalog("nba");
  const fitsAll = (s: ReturnType<typeof init>) =>
    s.offer.every((id) => fits(nba.find((i) => i.id === id)!, s.landing!, s.on!));

  it("lands on an era and team and offers only players who fit", () => {
    const s = init(cfg, nba, 3, 1, 21, ["era", "team"]);
    expect(s.landing?.era).toMatch(/^\d{4}s$/);
    expect(s.landing?.team).toBeTruthy();
    expect(s.offer.length).toBeGreaterThanOrEqual(2);
    expect(fitsAll(s)).toBe(true);
    const t = pick(s, s.offer[0]!);
    expect(t.draft.picks.length).toBe(1);
    expect(fitsAll(t)).toBe(true);
    expect(t.offer).not.toContain(s.offer[0]);
  });

  it("a respin can keep the era and only spin the team", () => {
    const s = init(cfg, nba, 3, 2, 21, ["era", "team"]);
    const p = turnPlayer(s.draft);
    const t = reroll(s, ["era"]);
    expect(t.landing!.era).toBe(s.landing!.era);
    expect(t.landing!.team).not.toBe(s.landing!.team);
    expect(t.rerolls[p]).toBe(1);
    expect(fitsAll(t)).toBe(true);
  });

  it("a respin that can't move costs nothing", () => {
    const s = init(cfg, nba, 3, 2, 21, ["era", "team"]);
    expect(reroll(s, ["era", "team"])).toBe(s);
  });

  it("unlimited respins never run out", () => {
    let s = init(cfg, nba, 3, UNLIMITED, 4, ["team"]);
    const p = turnPlayer(s.draft);
    for (let n = 0; n < 5; n++) s = reroll(s);
    expect(s.rerolls[p]).toBe(UNLIMITED);
  });

  it("auto picks from the landing and finishes the draft", () => {
    let s = init(cfg, nba, 3, 0, 8, ["era", "team"]);
    let guard = 0;
    while (!s.draft.done && guard++ < 50) {
      const offer = s.offer;
      s = auto(s);
      expect(offer).toContain(s.draft.picks[s.draft.picks.length - 1]!.itemId);
    }
    expect(s.draft.done).toBe(true);
  });
});
