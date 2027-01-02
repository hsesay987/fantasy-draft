import { describe, expect, it } from "vitest";
import { isRight, WORDS } from "../formats/tallorder";
import { TALL_CARDS } from "./cards";
import { tallDeck } from "./source";

const NUMBERS = new Set("zero one two three four five six seven eight nine ten eleven twelve twenty thirty hundred thousand".split(" "));

describe("Tall Order questions", () => {
  it("registers a deck of at least 200, each its own", () => {
    expect(tallDeck()).toBe(TALL_CARDS);
    expect(TALL_CARDS.length).toBeGreaterThanOrEqual(200);
    for (const c of TALL_CARDS) expect(c.id).toMatch(/^to:[a-z0-9-]+$/);
    expect(new Set(TALL_CARDS.map((c) => c.id)).size).toBe(TALL_CARDS.length);
    expect(new Set(TALL_CARDS.map((c) => c.q.toLowerCase())).size).toBe(TALL_CARDS.length);
    const uses = new Map<string, number>();
    for (const c of TALL_CARDS) uses.set(c.answers[0]!, (uses.get(c.answers[0]!) ?? 0) + 1);
    expect([...uses].filter(([, n]) => n > 3)).toEqual([]);
  });

  it("asks exactly ten words, and never says its own answer", () => {
    for (const c of TALL_CARDS) {
      expect(c.q.split(" ").length, c.q).toBe(WORDS);
      expect(c.q, c.q).toMatch(/^\S.*\S\?$/);
      expect(c.q).not.toMatch(/\s{2}/);
      const said = new Set(c.q.toLowerCase().match(/[\p{L}\d'-]+/gu));
      expect(c.answers[0]!.toLowerCase().split(" ").filter((w) => w.length > 3 && said.has(w)), c.q).toEqual([]);
    }
  });

  it("has short answers that are not numbers, and a source", () => {
    for (const c of TALL_CARDS) {
      const a = c.answers[0]!;
      expect(a.split(" ").length, a).toBeLessThanOrEqual(3);
      expect(/\d/.test(a) || NUMBERS.has(a.toLowerCase()), a).toBe(false);
      for (const x of c.answers) expect(isRight(c, x), `${a}: ${x}`).toBe(true);
      for (const x of c.not ?? []) expect(isRight(c, x), `${a}: ${x}`).toBe(false);
      expect(c.src).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/);
    }
  });

  it("never takes another question's answer for its own", () => {
    const mixed: string[] = [];
    for (const a of TALL_CARDS) for (const b of TALL_CARDS) {
      if (isRight(a, b.answers[0]!) && !b.answers.some((x) => a.answers.some((y) => x.toLowerCase() === y.toLowerCase()))) mixed.push(`${a.answers[0]} takes ${b.answers[0]}`);
    }
    expect(mixed).toEqual([]);
  });
});
