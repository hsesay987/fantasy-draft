import { describe, expect, it } from "vitest";
import { BLUFF_CARDS, sportsCards } from "../bluff/cards";
import { bluffDecks } from "../bluff/source";
import type { BluffCard } from "../bluff/types";
import { getCatalog } from "../catalogs";
import { revealRows } from "../../play/views/bluffBoard";
import * as SB from "./bluff";

const W = (n: number): BluffCard => ({ id: `sb:w${n}`, text: `Fact ${n} is ___`, answer: "unicorn", alts: ["a horse with a horn"] });
const N = (n: number, answer = 100, close?: number): BluffCard => ({ id: `sb:n${n}`, text: `Number ${n} is ___`, answer: String(answer), num: true, ...(close !== undefined ? { close } : {}) });
const BANK = [W(1), W(2), W(3), W(4)];
const players = ["Ann", "Bo", "Cy", "Di"];
const start = (rounds = 3, bank = BANK) => SB.init({ players, bank, rounds, seed: 5, now: 0 });
const lieAll = (s: SB.BluffState, who = players) => who.reduce((x, p) => SB.write(x, p, `${p}'s lie`), s);
const at = (s: SB.BluffState, w: string) => s.order.indexOf(w);
const truthAt = (s: SB.BluffState) => s.order.indexOf(SB.TRUTH);

describe("Stat Bluff cards", () => {
  it("has a big written deck with unique ids and texts, a blank in each, and numbers that are numbers", () => {
    expect(BLUFF_CARDS.length).toBeGreaterThanOrEqual(90);
    expect(new Set(BLUFF_CARDS.map((c) => c.id)).size).toBe(BLUFF_CARDS.length);
    expect(new Set(BLUFF_CARDS.map((c) => c.text.toLowerCase())).size).toBe(BLUFF_CARDS.length);
    for (const c of BLUFF_CARDS) {
      expect(c.text).toContain("___");
      expect(c.text.length).toBeLessThanOrEqual(100);
      if (c.num) expect(Number.isFinite(Number(c.answer))).toBe(true);
      else expect(c.answer.length).toBeLessThanOrEqual(SB.MAX_LIE);
    }
  });

  it("makes sports cards from the NBA catalog", () => {
    const cards = sportsCards();
    expect(cards.length).toBeGreaterThan(100);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    expect(cards.every((c) => c.num && c.text.includes("___") && Number.isFinite(Number(c.answer)))).toBe(true);
  });

  it("gives every written fact a source, and only hands the deck to the server", () => {
    for (const c of BLUFF_CARDS) expect(c.src, c.text).toMatch(/^https:\/\/\S+$/);
    expect(bluffDecks().written).toBe(BLUFF_CARDS);
  });

  it("names each NBA season by the year it started, the way the source does", () => {
    const card = (id: string) => sportsCards().find((c) => c.id === `sb:nba:${id}`);
    expect(card("michael-jordan:ppg")).toMatchObject({ text: "In 1986-87, Michael Jordan scored ___ points a game", answer: "37.1" });
    expect(card("lebron-james:ppg")).toMatchObject({ text: "In 2007-08, LeBron James scored ___ points a game", answer: "30" });
    // A best season can't come before a player's first, and no season in the data has started later than 2025-26.
    for (const p of getCatalog("nba")) {
      const f = (p as { facts?: { from?: number; peak?: { season: string } } }).facts!, y = Number(f.peak!.season.slice(0, 4));
      expect(y, p.name).toBeGreaterThanOrEqual(f.from!);
      expect(y, p.name).toBeLessThanOrEqual(2025);
    }
  });

  it("leaves out NBA numbers that can change or that mix in the ABA", () => {
    const ids = new Set(sportsCards().map((c) => c.id));
    expect(ids.has("sb:nba:lebron-james:as")).toBe(false); // still playing
    expect(ids.has("sb:nba:luka-doncic:ppg")).toBe(false); // from a season that wasn't over
    expect(ids.has("sb:nba:julius-erving:from")).toBe(false); // ABA first
    expect(ids.has("sb:nba:julius-erving:as")).toBe(false);
    expect(ids.has("sb:nba:michael-jordan:as")).toBe(true);
  });
});

describe("Stat Bluff", () => {
  it("deals new cards first, and every second one from sports when they are on", () => {
    const [cards] = SB.deal(BANK, [N(1), N(2)], 4, [], 1);
    expect(cards.map((c) => !!c.num)).toEqual([false, true, false, true]);
    expect(SB.deal(BANK, [], 1, ["sb:w1", "sb:w2", "sb:w3"], 2)[0].map((c) => c.id)).toEqual(["sb:w4"]);
    expect(SB.deal([W(1)], [], 3, [], 1)[0]).toHaveLength(1);
  });

  it("refuses the truth, close numbers and words on number cards", () => {
    const w = W(1);
    expect(SB.refuse(w, "Unicorns!")).toMatch(/truth/);
    expect(SB.refuse(w, "the unicorn")).toMatch(/truth/);
    expect(SB.refuse(w, "A horse with a horn")).toMatch(/truth/);
    expect(SB.refuse(w, "dragon")).toBeNull();
    expect(SB.refuse(w, "   ")).toBe("Write a lie");
    expect(SB.refuse(N(1, 100), "1,00")).toMatch(/truth/);
    expect(SB.refuse(N(1, 100), "104")).toMatch(/close/);
    expect(SB.refuse(N(1, 100), "106")).toBeNull();
    expect(SB.refuse(N(1, 1967, 0), "1968")).toBeNull();
    expect(SB.refuse(N(1, 1967, 0), "1967")).toMatch(/truth/);
    expect(SB.refuse(N(1), "lots")).toMatch(/number/);
  });

  it("stores lies, shows numbers in one format, and hides the answer and writers while picking", () => {
    let s = SB.init({ players, bank: [N(1, 1665)], rounds: 1, seed: 3, now: 0 });
    s = SB.write(s, "Ann", "2000");
    expect(s.lies.Ann).toBe("2,000");
    expect(SB.write(s, "Bo", "1665")).toBe(s);
    expect(SB.write(s, "Zed", "900")).toBe(s);
    s = SB.write(SB.write(SB.write(s, "Bo", "900"), "Cy", "1,200"), "Di", "3000");
    expect(s.phase).toBe("write");
    const v0 = SB.redactFor(s, "Ann");
    expect(v0.cards[0]!.answer).toBe("");
    s = SB.settle(s, [], 10);
    expect(s.phase).toBe("pick");
    expect(s.order).toHaveLength(5);
    const v = SB.redactFor(s, "Ann");
    expect(v.entries.map((e) => e.text).sort()).toEqual(["1,200", "1,665", "2,000", "3,000", "900"]);
    expect(v.mineAt).toBe(at(s, "Ann"));
    expect(v.cards[0]!.answer).toBe("");
    expect(JSON.stringify(v)).not.toContain("Bo's");
  });

  it("scores the truth, fooled players and the funniest lie, and doubles the final round", () => {
    let s = SB.settle(lieAll(start(2)), [], 1);
    expect(SB.pick(s, "Ann", at(s, "Ann"))).toBe(s);
    s = SB.pick(s, "Ann", truthAt(s));
    s = SB.pick(s, "Bo", at(s, "Ann"));
    s = SB.pick(s, "Cy", at(s, "Ann"));
    s = SB.pick(s, "Di", truthAt(s));
    s = SB.settle(s, [], 2);
    expect(s.phase).toBe("reveal");
    expect(s.points).toEqual({ Ann: 4, Bo: 0, Cy: 0, Di: 2 });
    const h = s.history[0]!;
    expect(SB.laugh(s, "Bo", h.order.indexOf("Bo"))).toBe(s);
    expect(SB.laugh(s, "Bo", h.order.indexOf(SB.TRUTH))).toBe(s);
    s = SB.laugh(SB.laugh(s, "Bo", h.order.indexOf("Cy")), "Ann", h.order.indexOf("Cy"));
    s = SB.next(s, 3);
    expect(s.points.Cy).toBe(1);
    expect(s.history[0]!.funniest).toEqual(["Cy"]);
    expect(s.history[0]!.gained.Cy).toBe(1);
    expect(s.round).toBe(1);
    expect(s.phase).toBe("write");
    // Final round: everything doubles.
    s = SB.settle(lieAll(s), [], 4);
    s = SB.pick(s, "Ann", truthAt(s));
    s = SB.pick(s, "Bo", at(s, "Di"));
    s = SB.tick(s, 4 + SB.PICK_MS);
    expect(s.history[1]!.times).toBe(2);
    expect(s.points.Ann).toBe(8);
    expect(s.points.Di).toBe(4);
    s = SB.laugh(s, "Ann", s.history[1]!.order.indexOf("Di"));
    s = SB.next(s, 5);
    expect(s.done).toBe(true);
    expect(s.points.Di).toBe(6);
  });

  it("lets the host strike a lie but not the truth, dropping picks on it", () => {
    let s = SB.settle(lieAll(start(1)), [], 1);
    s = SB.pick(s, "Ann", at(s, "Bo"));
    expect(SB.strike(s, "TV", truthAt(s))).toBe(s); // a host who isn't playing
    s = SB.strike(s, "TV", at(s, "Bo"));
    expect(s.picks.Ann).toBeUndefined();
    expect(SB.pick(s, "Cy", at(s, "Bo"))).toBe(s);
    expect(SB.redactFor(s, "Cy").entries[at(s, "Bo")]!.struck).toBe(true);
  });

  it("makes a playing host pick before striking, and then keeps that pick, so Strike can't find the truth", () => {
    let s = SB.settle(lieAll(start(1)), [], 1);
    expect(SB.strike(s, "Ann", truthAt(s))).toBe(s);
    expect(SB.strike(s, "Ann", at(s, "Cy"))).toBe(s);
    s = SB.pick(s, "Ann", at(s, "Bo"));
    expect(SB.strike(s, "Ann", at(s, "Bo"))).toBe(s); // not the one they picked
    s = SB.strike(s, "Ann", truthAt(s));
    expect(s.struck).toEqual([]);
    expect(SB.pick(s, "Ann", truthAt(s))).toBe(s);
    s = SB.strike(s, "Ann", at(s, "Cy"));
    expect(s.struck).toEqual(["Cy"]);
  });

  it("never sends the source page before the reveal", () => {
    const s = start(1, [{ ...W(1), src: "https://en.wikipedia.org/wiki/Unicorn" }]);
    expect(JSON.stringify(SB.redactFor(s, "Ann"))).not.toMatch(/unicorn/i);
  });

  it("calls a round off with fewer than two lies, and doesn't wait for players who left", () => {
    let s = SB.write(start(1), "Ann", "a lie");
    s = SB.tick(s, SB.WRITE_MS);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]!.calledOff).toBe(true);
    let t = lieAll(start(1), ["Ann", "Bo", "Cy"]);
    t = SB.settle(t, ["Di"], 1);
    expect(t.phase).toBe("pick");
  });

  it("shows a lie two players wrote once, and scores both of them", () => {
    let s = SB.write(SB.write(SB.write(SB.write(start(2), "Ann", "Dragon"), "Bo", "the dragon!"), "Cy", "goose"), "Di", "moose");
    s = SB.settle(s, [], 1);
    expect(s.order).toHaveLength(4);
    const dragon = at(s, "Ann");
    expect(s.twins).toEqual({ Ann: ["Bo"] });
    expect(SB.redactFor(s, "Bo").mineAt).toBe(dragon);
    expect(SB.redactFor(s, "Bo")).not.toHaveProperty("twins");
    expect(SB.pick(s, "Bo", dragon)).toBe(s);
    s = SB.pick(SB.pick(SB.pick(SB.pick(s, "Ann", truthAt(s)), "Bo", at(s, "Cy")), "Cy", dragon), "Di", dragon);
    s = SB.settle(s, [], 2);
    expect(s.points).toEqual({ Ann: 4, Bo: 2, Cy: 1, Di: 0 });
    expect(SB.laugh(s, "Bo", dragon)).toBe(s);
    s = SB.next(SB.laugh(s, "Cy", dragon), 3);
    expect(s.points).toMatchObject({ Ann: 5, Bo: 3 });
    const row = revealRows(s.history[0]!)[0]!;
    expect(row.writers).toEqual(["Ann", "Bo"]);
    expect(row.gained).toBe(3); // two fooled and the laugh, not Ann's points for finding the truth
  });

  it("calls a round off when everyone wrote the same lie", () => {
    const s = SB.settle(["Ann", "Bo", "Cy", "Di"].reduce((x, p) => SB.write(x, p, "Dragon"), start(1)), [], 1);
    expect(s.history[0]!.calledOff).toBe(true);
  });
});
