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

  // From the branch review: real guesses that were scored wrong, and other real things that passed as typos.
  const card = (answer: string, at = 0) => TALL_CARDS.filter((c) => c.answers[0] === answer)[at]!;
  it("takes what people really call it", () => {
    const say: [string, string[]][] = [
      ["Marie Curie", ["Madame Curie"]], ["Plague", ["Black plague", "the bubonic plague"]], ["Martin Luther King", ["Martin Luther King Junior", "Doctor Martin Luther King", "MLK Jr", "martin luther king jr."]],
      ["Elizabeth II", ["Queen Elizabeth the Second", "Elizabeth 2", "Queen Elizabeth"]], ["Salt", ["Sea salt", "Table salt"]], ["Nemo", ["Finding Nemo"]], ["Santa Claus", ["St Nicholas", "St Nick", "St. Nick"]],
      ["Michael Jackson", ["MJ"]], ["Michael Jordan", ["MJ"]], ["The Wrights", ["Orville Wright", "Wright bros"]], ["Rubik's Cube", ["Rubik", "Rubiks"]], ["Helicopter", ["chopper"]], ["Umbrella", ["brolly"]], ["Earthquake", ["quake"]],
      ["Hamburger", ["Beefburger"]], ["Camel", ["Dromedary"]], ["Istanbul", ["Constantinople"]], ["Loch Ness", ["Lake Ness"]], ["Sushi", ["Nigiri"]], ["Orca", ["Pilot whale"]], ["Rosa Parks", ["Claudette Colvin"]], ["Owl", ["owls"]],
    ];
    for (const [a, texts] of say) for (const t of texts) expect(isRight(card(a), t), `${a}: ${t}`).toBe(true);
  });

  it("doesn't take something else real for a typo", () => {
    const not: [string, string[]][] = [
      ["Basketball", ["baseball"]], ["Curling", ["hurling"]], ["Bat", ["cat", "cats", "rats"]], ["Horse", ["house"]], ["South Africa", ["North Africa", "South America"]],
      ["Henry VIII", ["Henry the 7th", "Henry the 6th", "Henry VII", "King Henry VII", "Henry the Seventh"]], ["Elizabeth II", ["Queen Elizabeth I", "Elizabeth the First", "Elizabeth 1", "Victoria"]], ["Bee", ["beer", "beef"]], ["Femur", ["lemur"]], ["Corn", ["acorn"]], ["Golf", ["wolf"]],
    ];
    for (const [a, texts] of not) for (const t of texts) expect(isRight(card(a), t), `${a}: ${t}`).toBe(false);
  });
});
