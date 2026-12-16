import { describe, it, expect } from "vitest";
import { applyAction, buildTeams, currentTurn, initGame, isDone, type GameState } from "./core";
import { checkCustom, criteriaMissions, customDeck, customDraftDeck, draftRoomSize, customItems, customMissions, customSetup, customStatName, customSummary, customText, CUSTOM_KINDS, type CustomDraft, type CustomGameData } from "./custom";
import * as B from "./formats/blind";
import * as A from "./formats/auction";
import * as J from "./formats/jeopardy";
import * as F from "./formats/feud";
import type { FormatId, GameSetup } from "../play/types";

const draft = (over: Partial<CustomDraft> = {}) => ({
  kind: "draft", title: "Pizza toppings", description: "Settle it.",
  content: {
    noun: "Toppings", stats: ["Flavour", "Crunch", "Mess"],
    items: Array.from({ length: 12 }, (_, i) => ({ name: `Topping ${i + 1}`, group: i % 2 ? "Veg" : "Meat", values: [10 + i * 7, 95 - i * 6, (i * 37) % 100] })),
    lenses: [{ title: "Date night", blurb: "Tidy and tasty.", weights: [3, 1, 0] }, { title: "Game night", weights: [1, 3, 2] }],
    ...over,
  },
});
const summit = () => ({
  kind: "summit", title: "Our office", description: "",
  content: { categories: Array.from({ length: 4 }, (_, c) => ({ name: `Category ${c + 1}`, clues: Array.from({ length: 4 }, (_, q) => ({ q: `Question ${c}-${q}?`, right: `Right ${c}-${q}`, wrong: ["Wrong A", "Wrong B", "Wrong C"] })) })) },
});
const hotair = () => ({
  kind: "hotair", title: "Family answers", description: "",
  content: { surveys: Array.from({ length: 5 }, (_, s) => ({ q: `Name something ${s}`, answers: ["Alpha", "Bravo", "Charlie", "Delta"] })) },
});
const ok = (input: unknown): CustomGameData => { const r = checkCustom(input); if (!r.ok) throw new Error(r.errors.join(" | ")); return r.data; };

describe("checking a custom game", () => {
  it("accepts a well-formed game of every kind", () => {
    for (const g of [draft(), summit(), hotair()]) expect(checkCustom(g).ok).toBe(true);
    expect(CUSTOM_KINDS.map((k) => k.kind)).toEqual(["draft", "summit", "hotair", "vote", "insync", "sayless", "dodge", "npat", "criteria"]);
  });

  it("says what is wrong in the author's terms", () => {
    const errs = (g: unknown) => { const r = checkCustom(g); return r.ok ? [] : r.errors; };
    expect(errs({ kind: "nope" })[0]).toMatch(/kind/);
    expect(errs({ ...draft(), title: "a" }).join()).toMatch(/title/);
    expect(errs(draft({ items: [{ name: "Only one", values: [1, 2, 3] }] })).join()).toMatch(/between 8 and 120/);
    expect(errs(draft({ stats: ["Flavour", "flavour "] })).join()).toMatch(/share a name/);
    expect(errs(draft({ lenses: [{ title: "Nothing", weights: [0, 0, 0] }] })).join()).toMatch(/does not weigh/);
    const same = draft(); same.content.items.forEach((i) => (i.values[1] = 50));
    expect(errs(same).join()).toMatch(/same Crunch/);
    const twice = draft(); twice.content.items[1]!.name = "topping 1";
    expect(errs(twice).join()).toMatch(/listed twice/);
    const s = summit(); s.content.categories[0]!.clues[2]!.wrong = ["Right 0-2", "x", "y"];
    expect(errs(s).join()).toMatch(/wrong answers that all differ/);
    const h = hotair(); h.content.surveys[0]!.answers = ["One"];
    expect(errs(h).join()).toMatch(/at least 3 answers/);
  });

  it("cleans what it keeps: trims, clamps and drops control characters", () => {
    const g = draft(); g.title = "  Pizza\u0007  toppings  "; g.content.items[0]!.values = [999, -5, Number.NaN];
    const d = ok(g);
    expect(d.title).toBe("Pizza toppings");
    expect((d.content as CustomDraft).items[0]!.values).toEqual([100, 0, 0]);
  });

  it("never throws on junk", () => {
    for (const junk of [null, undefined, 5, "x", [], { kind: "draft", content: { items: "no", stats: 7, lenses: null } }, { kind: "summit", content: { categories: [{ name: "a", clues: [null, 3] }] } }]) expect(checkCustom(junk).ok).toBe(false);
  });

  it("lists every written word for moderation, and summarises the size", () => {
    const d = ok(draft());
    expect(customText(d)).toEqual(expect.arrayContaining(["Pizza toppings", "Flavour", "Topping 3", "Date night", "Tidy and tasty."]));
    expect(customText(ok(summit()))).toContain("Wrong B");
    expect(customSummary(d)).toBe("12 picks · 3 stats · 2 lenses");
    expect(customSummary(ok(summit()))).toBe("4 categories · 16 clues");
    expect(customSummary(ok(hotair()))).toBe("5 questions");
  });
});

/** Play a whole game with simple bots, only ever using public actions. */
function play(setup: GameSetup): GameState {
  let s = initGame(setup, 0), now = 0, guard = 0;
  while (!isDone(setup, s) && guard++ < 800) {
    now += 400;
    const who = currentTurn(setup, s);
    if (setup.format === "blind") s = applyAction(setup, s, { type: "place", by: who!, rank: B.freeRanks(s as B.BlindState, who!)[0]! }, now);
    else if (setup.format === "auction") {
      const a = s as A.AuctionState, o = A.opener(a)!;
      s = applyAction(setup, s, guard % 2 ? { type: "bid", by: o, amount: 1 } : { type: "pass", by: o }, now);
      s = applyAction(setup, s, { type: "tick" }, a.deadline ?? now + 99999);
    } else if (setup.format === "keep") s = applyAction(setup, s, { type: "answer", by: who!, choice: guard % 3 ? "keep" : "delete" }, now);
    else s = applyAction(setup, s, { type: "auto", by: who! }, now);
  }
  return s;
}

describe("playing a custom game", () => {
  const d = ok(draft());
  const content = d.content as CustomDraft;

  it("turns the author's stats and lenses into items and missions the engine scores", () => {
    const items = customItems(content), missions = customMissions(content);
    expect(items).toHaveLength(12);
    expect(new Set(items.map((i) => i.id)).size).toBe(12);
    expect(Object.keys(items[0]!.stats)).toEqual(["c0-flavour", "c1-crunch", "c2-mess"]);
    expect(missions[0]!.weights).toEqual({ "c0-flavour": 3, "c1-crunch": 1 });
    expect(customStatName(content, "c1-crunch")).toBe("Crunch");
  });

  it.each(["spin", "snake", "auction", "blind", "keep"] as FormatId[])("a custom pool plays %s to the end and scores every team", (format) => {
    const setup = customSetup(d, "abc123", { format, players: ["Ann", "Bob"], aiPlayers: [], lens: 1, seed: 7, id: "t" });
    expect(setup.pool).toBe("custom:abc123");
    expect(setup.mission.title).toBe("Game night");
    const s = play(setup);
    expect(isDone(setup, s)).toBe(true);
    const { teams } = buildTeams(setup, s);
    expect(teams.map((t) => t.player)).toEqual(["Ann", "Bob"]);
    for (const t of teams) {
      expect(t.items.length).toBeGreaterThan(0);
      expect(t.items.every((i) => i.custom)).toBe(true);
      expect(t.baseline).toBeGreaterThan(0);
      expect(t.baseline).toBeLessThanOrEqual(100);
    }
  });

  it("a format the kind does not support falls back to its first one", () => {
    expect(customSetup(d, "x", { format: "mafia", players: ["A"], aiPlayers: [], seed: 1, id: "t" }).format).toBe("spin");
    expect(customSetup(ok(summit()), "x", { format: "spin", players: ["A"], aiPlayers: [], seed: 1, id: "t" }).format).toBe("jeopardy");
  });

  it("a custom Summit board uses exactly the author's categories and clues", () => {
    const setup = customSetup(ok(summit()), "s1", { format: "jeopardy", players: ["Ann", "Bob"], aiPlayers: [], seed: 3, id: "t" });
    const s = initGame(setup, 0) as J.JeopardyState;
    expect([...s.cats].sort()).toEqual(["Category 1", "Category 2", "Category 3", "Category 4"]);
    expect(s.cells.map((c) => c.q)).toContain("Question 2-3?");
    expect(isDone(setup, s)).toBe(false);
  });

  it("custom Hot Air surveys play with the author's answers on the board", () => {
    const setup = customSetup(ok(hotair()), "h1", { format: "feud", players: ["Ann", "Bob"], aiPlayers: [], seed: 3, id: "t" });
    let s = initGame(setup, 0) as F.FeudState;
    expect(s.rounds).toHaveLength(5);
    expect(s.rounds[0]!.board).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    s = applyAction(setup, s, { type: "answer", by: F.turnPlayer(s)!, choice: "alpha" }, 1) as F.FeudState;
    expect(Object.values(s.points).some((p) => p === 50)).toBe(true);
  });
});

const n = (k: number, f: (i: number) => unknown) => Array.from({ length: k }, (_, i) => f(i));
const decks = {
  vote: () => ({ kind: "vote", title: "Hot takes", description: "", content: { ask: "Which side?", cards: n(8, (i) => ({ prompt: `Prompt ${i + 1}`, a: "Yes", b: "No" })) } }),
  insync: () => ({ kind: "insync", title: "Office scale", description: "", content: { pairs: n(8, (i) => ({ left: `Cold ${i + 1}`, right: `Hot ${i + 1}` })) } }),
  sayless: () => ({ kind: "sayless", title: "Our words", description: "", content: { words: n(20, (i) => ({ name: `Word ${i + 1}`, par: 3 })) } }),
  dodge: () => ({ kind: "dodge", title: "Our lists", description: "", content: { categories: n(12, (i) => `Category ${i + 1}`) } }),
  npat: () => ({ kind: "npat", title: "Office NPAT", description: "", content: { questions: n(8, (i) => `Something in drawer ${i + 1}`) } }),
};
const errsOf = (g: unknown) => { const r = checkCustom(g); return r.ok ? [] : r.errors; };

describe("party deck kinds", () => {
  it("accepts a minimal deck of each kind", () => {
    for (const make of Object.values(decks)) expect(errsOf(make())).toEqual([]);
  });

  it("enforces sizes, duplicates and pars", () => {
    const v = decks.vote(); v.content.cards = v.content.cards.slice(0, 7);
    expect(errsOf(v).join()).toMatch(/Add between 8 and 60 cards/);
    const d = decks.dodge(); d.content.categories[1] = "category 1";
    expect(errsOf(d).join()).toMatch(/listed twice/);
    const i = decks.insync(); (i.content.pairs[0] as { right: string }).right = "cold 1";
    expect(errsOf(i).join()).toMatch(/same at both ends/);
    const s = decks.sayless(); (s.content.words[0] as { par: number }).par = 5;
    expect((ok(s).content as { words: { par: number }[] }).words[0]!.par).toBe(3);
    const empty = decks.vote(); (empty.content.cards[0] as { b: string }).b = "";
    expect(errsOf(empty).join()).toMatch(/needs a prompt and two sides/);
  });

  it("lists every word for moderation and summarises the size", () => {
    const text = customText(ok(decks.vote()));
    expect(text).toEqual(expect.arrayContaining(["Which side?", "Prompt 1", "Yes", "No"]));
    expect(customText(ok(decks.insync()))).toEqual(expect.arrayContaining(["Cold 1", "Hot 1"]));
    expect(customText(ok(decks.sayless()))).toContain("Word 20");
    expect(customText(ok(decks.dodge()))).toContain("Category 12");
    expect(customSummary(ok(decks.vote()))).toBe("8 cards");
    expect(customSummary(ok(decks.insync()))).toBe("8 pairs");
    expect(customSummary(ok(decks.sayless()))).toBe("20 words");
    expect(customSummary(ok(decks.dodge()))).toBe("12 categories");
  });

  it("turns a deck into what the engines deal from", () => {
    const v = customDeck(ok(decks.vote()), "abcdefgh");
    expect(v).toMatchObject({ slug: "abcdefgh", title: "Hot takes" });
    expect(v.cards![0]).toEqual({ id: "cu-1", prompt: "Prompt 1", a: "Yes", b: "No" });
    expect(customDeck(ok(decks.insync()), "x").pairs![0]).toEqual({ id: "cu-1", left: "Cold 1", right: "Hot 1" });
    expect(customDeck(ok(decks.sayless()), "x").words![0]).toEqual({ name: "Word 1", par: 3 });
    expect(customDeck(ok(decks.dodge()), "x").categories).toHaveLength(12);
  });
});

describe("batch 2: questions", () => {
  it("checks an NPAT question deck", () => {
    const few = decks.npat(); few.content.questions = few.content.questions.slice(0, 7);
    expect(errsOf(few).join()).toMatch(/Add between 8 and 80 questions/);
    const twice = decks.npat(); twice.content.questions[1] = "something in DRAWER 1";
    expect(errsOf(twice).join()).toMatch(/listed twice/);
    expect(customText(ok(decks.npat()))).toContain("Something in drawer 8");
    expect(customSummary(ok(decks.npat()))).toBe("8 questions");
    expect(customDeck(ok(decks.npat()), "x").questions).toEqual(n(8, (i) => `Something in drawer ${i + 1}`));
  });

  it("lets a Summit board play in Party Trivia and Top Rung rooms, and NPAT questions in an NPAT room", () => {
    const kinds = Object.fromEntries(CUSTOM_KINDS.map((k) => [k.kind, k]));
    expect(kinds.summit!.rooms).toEqual(["partytrivia", "toprung"]);
    expect(kinds.npat).toMatchObject({ formats: ["npat"], room: true });
    // A board in a room carries only its name: the questions travel as the room's quiz, which the server redacts.
    expect(customDeck(ok(summit()), "abcdefgh")).toEqual({ slug: "abcdefgh", title: "Our office" });
  });
});

describe("batch 3: draft missions for a built-in topic", () => {
  // Superheroes are judged on power, intellect, speed, durability and combat, in that order.
  const criteria = (missions: unknown[] = [{ title: "Bank heist", blurb: "In and out.", weights: [0, 3, 2, 0, 1] }], topic = "superheroes") =>
    ({ kind: "criteria", title: "Office heroes", description: "", content: { topic, missions } });

  it("accepts missions for a draftable topic and says what is wrong in the author's terms", () => {
    expect(errsOf(criteria())).toEqual([]);
    expect(errsOf(criteria(undefined, "weapons")).join()).toMatch(/Pick a topic/);
    expect(errsOf(criteria(undefined, "nope")).join()).toMatch(/Pick a topic/);
    expect(errsOf(criteria([])).join()).toMatch(/between 1 and 8 missions/);
    expect(errsOf(criteria([{ title: "Nap", weights: [0, 0, 0, 0, 0] }])).join()).toMatch(/"Nap" does not weigh any stat/);
    expect(errsOf(criteria([{ title: "A", weights: [1, 1, 1, 1, 1] }, { title: "a ", weights: [1, 1, 1, 1, 1] }])).join()).toMatch(/listed twice/);
    // Weights are clamped to 0 to 3 in half steps; missing ones are 0.
    const w = (ok(criteria([{ title: "Odd", weights: [9, -2, 1.26, "x"] }])).content as { missions: { weights: number[] }[] }).missions[0]!.weights;
    expect(w).toEqual([3, 0, 1.5, 0, 0]);
  });

  it("turns missions into scenarios keyed by the topic's stats, and counts them", () => {
    const g = ok(criteria());
    expect(criteriaMissions(g.content as never)).toEqual([{ id: "cm-0", title: "Bank heist", blurb: "In and out.", weights: { intellect: 3, speed: 2, combat: 1 } }]);
    expect(customSummary(g)).toBe("1 mission");
    expect(customText(g)).toEqual(expect.arrayContaining(["Bank heist", "In and out."]));
    expect(CUSTOM_KINDS.find((k) => k.kind === "criteria")).toMatchObject({ formats: ["snake", "spin", "auction", "keep"] });
  });
});


describe("community draft pools in rooms", () => {
  it("carries every thing and every lens of a draft pool", () => {
    const g = ok(draft());
    const deck = customDraftDeck(g, "abcd2345");
    expect(deck.slug).toBe("abcd2345");
    expect(deck.title).toBe("Pizza toppings");
    expect(deck.draft!.items.map((i) => i.id)).toEqual(customItems(g.content as CustomDraft).map((i) => i.id));
    expect(deck.draft!.items[0]!.id).toMatch(/^cu-0-/);
    expect(deck.draft!.missions[0]!.id).toBe("lens-0");
    expect(customDeck(g, "abcd2345").draft).toEqual(deck.draft);
  });

  it("sizes teams from the pool and the players", () => {
    expect(draftRoomSize(8, 4)).toEqual({ teamSize: 2, rankSize: 8, budget: 10 });
    expect(draftRoomSize(30, 2)).toEqual({ teamSize: 5, rankSize: 8, budget: 25 });
    expect(draftRoomSize(9, 3)).toEqual({ teamSize: 3, rankSize: 8, budget: 15 });
    expect(draftRoomSize(8, 5)).toEqual({ error: "This pool has 8 things: up to 4 players" });
  });
});
