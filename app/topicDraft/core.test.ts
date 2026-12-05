import { describe, it, expect } from "vitest";
import { applyAction, buildTeams, currentTurn, initGame, isDone, timeoutAction, type Action, type GameState } from "./core";
import { DEFAULT_OPTS, type FormatId, type GameSetup } from "../play/types";
import { missionsFor, metricsFor } from "./missions";
import { LOADOUT_PRESETS } from "./formats/loadout";
import { rolesFor } from "./formats/position";
import * as P from "./formats/position";
import * as B from "./formats/blind";
import * as A from "./formats/auction";
import * as NQ from "./formats/npatQuestion";

function setupFor(format: FormatId, players = ["Ann", "Bob"], extra: Partial<GameSetup["opts"]> = {}): GameSetup {
  const pool = "superheroes";
  const mission = format === "blind" ? metricsFor(pool)[0]! : missionsFor(pool)[0]!;
  return {
    id: "t", format, pool, players, aiPlayers: [], mission, mystery: false,
    loadout: format === "loadout" ? LOADOUT_PRESETS[0]! : null, roles: rolesFor(pool),
    opts: { ...DEFAULT_OPTS, teamSize: 3, timerSeconds: null, rankSize: 5, ...extra }, seed: 42,
  };
}

/** Play a whole game with simple bots, only ever using public actions. */
function play(setup: GameSetup): GameState {
  let s = initGame(setup, 0);
  let now = 0;
  let guard = 0;
  while (!isDone(setup, s) && guard++ < 600) {
    now += 400;
    const who = currentTurn(setup, s);
    if (setup.format === "position") {
      for (const p of setup.players) {
        s = applyAction(setup, s, { type: "autoAssign", by: p }, now);
        s = applyAction(setup, s, { type: "lock", by: p }, now);
      }
    } else if (setup.format === "blind") {
      const b = s as B.BlindState;
      s = applyAction(setup, s, { type: "place", by: who!, rank: B.freeRanks(b, who!)[0]! }, now);
    } else if (setup.format === "auction") {
      const a = s as A.AuctionState;
      if (a.nominate?.offer) {
        s = applyAction(setup, s, { type: "nominate", by: A.nominator(a)!, itemId: a.nominate.offer[0]! }, now);
        continue;
      }
      const o = A.opener(a)!;
      s = applyAction(setup, s, Math.random() < 0.5 ? { type: "bid", by: o, amount: 1 } : { type: "pass", by: o }, now);
      s = applyAction(setup, s, { type: "tick" }, a.deadline ?? now + 99999);
    } else {
      s = applyAction(setup, s, { type: "auto", by: who! }, now);
    }
  }
  return s;
}

describe("game core", () => {
  it.each(["snake", "spin", "auction", "loadout", "position", "blind"] as FormatId[])("%s plays to completion and builds teams", (format) => {
    const setup = setupFor(format);
    const s = play(setup);
    expect(isDone(setup, s)).toBe(true);
    const { teams } = buildTeams(setup, s);
    expect(teams.map((t) => t.player)).toEqual(setup.players);
    for (const t of teams) {
      expect(t.items.length).toBeGreaterThan(0);
      expect(t.baseline).toBeGreaterThanOrEqual(0);
      expect(t.baseline).toBeLessThanOrEqual(100);
    }
  });

  it("random roll Classic and roll Loadout also complete", () => {
    for (const [f, o] of [["snake", { roll: true }], ["loadout", { roll: true, options: 3, rerolls: 0 }], ["position", { roll: true, options: 3, rerolls: 1 }], ["auction", { roll: true, options: 3 }], ["blind", { roll: true }]] as const) {
      const setup = setupFor(f, ["Ann", "Bob"], o);
      expect(isDone(setup, play(setup))).toBe(true);
    }
  });

  it("only the player on the clock can act in turn-based formats", () => {
    for (const f of ["snake", "spin", "loadout"] as FormatId[]) {
      const setup = setupFor(f);
      const s = initGame(setup, 0);
      const who = currentTurn(setup, s)!;
      const other = setup.players.find((p) => p !== who)!;
      expect(applyAction(setup, s, { type: "auto", by: other }, 1)).toBe(s);
      expect(applyAction(setup, s, { type: "auto", by: who }, 1)).not.toBe(s);
    }
    const blind = setupFor("blind");
    const bs = initGame(blind, 0);
    const wrong = currentTurn(blind, bs) === "Ann" ? "Bob" : "Ann";
    expect(applyAction(blind, bs, { type: "place", by: wrong, rank: 0 }, 1)).toBe(bs);
  });

  it("rejects actions from names that are not seated", () => {
    const setup = setupFor("snake");
    const s = initGame(setup, 0);
    expect(applyAction(setup, s, { type: "auto", by: "Mallory" }, 1)).toBe(s);
  });

  it("positions: you can only edit your own lineup", () => {
    const setup = setupFor("position");
    let s = initGame(setup, 0) as P.PositionState;
    const bobCard = s.hands.Bob![0]!;
    const hacked = applyAction(setup, s, { type: "assign", by: "Ann", roleId: s.roles[0]!.id, itemId: bobCard } as Action, 1) as P.PositionState;
    expect(hacked.assign.Ann).toEqual({}); // card not in Ann's hand
  });

  it("timeoutAction auto-plays the player on the clock, auctions need none", () => {
    const setup = setupFor("snake");
    const s = initGame(setup, 0);
    expect(timeoutAction(setup, s)).toEqual({ type: "auto", by: currentTurn(setup, s)! });
    expect(timeoutAction(setupFor("auction"), initGame(setupFor("auction"), 0))).toBeNull();
  });

  it("state survives a JSON round trip (server persistence / resume)", () => {
    for (const f of ["snake", "spin", "auction", "loadout", "position", "blind"] as FormatId[]) {
      const setup = setupFor(f);
      const s = play(setup);
      const again = JSON.parse(JSON.stringify(s));
      expect(buildTeams(setup, again).teams).toEqual(buildTeams(setup, s).teams);
    }
  });
});

describe("community decks on the setup", () => {
  const custom = (format: FormatId, deck: Partial<NonNullable<GameSetup["custom"]>>): GameSetup =>
    ({ ...setupFor(format, ["Ann", "Bob", "Cat"]), pool: "custom:abcdefgh", pools: ["custom:abcdefgh"], custom: { slug: "abcdefgh", title: "Ours", ...deck } });
  const n = (k: number) => Array.from({ length: k }, (_, i) => i + 1);

  it("Vote deals only the deck's cards", () => {
    const s = initGame(custom("vote", { cards: n(8).map((i) => ({ id: `cu-${i}`, prompt: `P${i}`, a: "A", b: "B" })) }), 0) as unknown as { cards: { id: string }[] };
    expect(s.cards.length).toBeGreaterThan(0);
    expect(s.cards.every((c) => c.id.startsWith("cu-"))).toBe(true);
  });
  it("In Sync deals only the deck's pairs", () => {
    const s = initGame(custom("insync", { pairs: n(8).map((i) => ({ id: `cu-${i}`, left: `L${i}`, right: `R${i}` })) }), 0) as unknown as { pairs: { id: string }[] };
    expect(s.pairs.length).toBeGreaterThan(0);
    expect(s.pairs.every((p) => p.id.startsWith("cu-"))).toBe(true);
  });
  it("Dodge deals only the deck's categories", () => {
    const cats = n(12).map((i) => `Ours ${i}`);
    const s = initGame(custom("dodge", { categories: cats }), 0) as unknown as { categories: string[] };
    expect(s.categories.length).toBeGreaterThan(0);
    expect(s.categories.every((c) => cats.includes(c))).toBe(true);
  });
  it("Say Less deals only the deck's words", () => {
    const words = n(30).map((i) => ({ name: `Secret ${i}`, par: 3 as const }));
    const s = initGame(custom("sayless", { words }), 0) as unknown as { deal: { name: string }[][] };
    const dealt = s.deal.flat();
    expect(dealt.length).toBeGreaterThan(0);
    expect(dealt.every((w) => w.name.startsWith("Secret "))).toBe(true);
  });
  it("NPAT asks only the deck's questions, with the ones a room has played going last", () => {
    const qs = n(10).map((i) => `Our question ${i}`);
    const base = custom("npat", { questions: qs });
    const setup = { ...base, opts: { ...base.opts, npatStyle: "question" as const, npatRounds: 5 } };
    const s = initGame(setup, 0) as unknown as { categories: string[] };
    expect(s.categories).toHaveLength(5);
    expect(s.categories.every((c) => qs.includes(c))).toBe(true);
    const seen = NQ.seenKeys(s as never).filter((k) => k.startsWith("nq:"));
    expect(seen).toHaveLength(5);
    const again = initGame({ ...setup, opts: { ...setup.opts, avoid: seen } }, 0) as unknown as { categories: string[] };
    expect(again.categories.some((c) => s.categories.includes(c))).toBe(false);
  });
  it("Top Rung climbs a board under its own title", () => {
    const categories = n(4).map((c) => ({ name: `Cat ${c}`, clues: n(4).map((q) => ({ q: `Q${c}-${q}?`, right: "Right", wrong: ["W1", "W2", "W3"] })) }));
    const s = initGame({ ...custom("toprung", {}), quiz: { categories } }, 0) as unknown as { topic: string; questions: { q: string }[] };
    expect(s.topic).toBe("Ours");
    expect(s.questions).toHaveLength(12);
  });
});
