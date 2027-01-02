import { describe, expect, it } from "vitest";
import * as T from "./tallorder";
import type { TallCard } from "../tallorder/types";

const words = (i: number) => `alpha${i} bravo${i} charlie${i} delta${i} echo${i} foxtrot${i} golf${i} hotel${i} india${i} juliet${i}?`;
const deck: TallCard[] = Array.from({ length: 20 }, (_, i) => ({ id: `to:${i}`, q: words(i), answers: [`Secret${"abcdefghijklmnopqrst"[i]}`], src: "https://example.com" }));
const FOUR = ["Ann", "Bo", "Cy", "Di"]; // Ann+Bo, Cy+Di
const start = (players = FOUR, o: Partial<Parameters<typeof T.init>[0]> = {}) => T.init({ players, teamMap: {}, deck, avoid: [], seed: 5, now: 0, ...o });
const right = (s: T.TallState) => s.cards[s.round]!.answers[0]!;
const cells = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Play one round: how many each team hides, and whether it answers right. */
function round(s: T.TallState, plays: [number, boolean][], now = s.phaseAt): T.TallState {
  const live = s.teams.map((_, i) => i).filter((i) => !s.out.includes(i));
  live.forEach((t, k) => { const b = T.builderOf(s, t); s = T.lock(T.hide(s, b, cells(plays[k]![0])), b, now); });
  expect(s.phase).toBe("guess");
  live.forEach((t, k) => { s = T.guess(s, T.guessersOf(s, t)[0]!, plays[k]![1] ? right(s) : "nonsense", now); });
  expect(s.phase).toBe("reveal");
  return s;
}
const towers = (s: T.TallState, ...n: number[]) => ({ ...s, teamPoints: n });

describe("pairing", () => {
  it("makes teams of two, with one of three for an odd number", () => {
    expect(T.pairUp(["A", "B"], {})).toEqual([["A", "B"]]);
    expect(T.pairUp(FOUR, {})).toEqual([["Ann", "Bo"], ["Cy", "Di"]]);
    expect(T.pairUp(["A", "B", "C", "D", "E"], {}).map((t) => t.length)).toEqual([2, 3]);
    expect(T.pairUp(["A", "B", "C"], {})).toEqual([["A", "B", "C"]]);
    expect(T.pairUp(Array.from({ length: 12 }, (_, i) => `P${i}`), {}).map((t) => t.length)).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it("keeps the host's pairs while they fit", () => {
    expect(T.pairUp(FOUR, { Ann: 1, Di: 1, Bo: 0, Cy: 0 })).toEqual([["Bo", "Cy"], ["Ann", "Di"]]);
    expect(T.pairUp(FOUR, { Ann: 0, Bo: 0, Cy: 0 })).toEqual([["Ann", "Bo"], ["Cy", "Di"]]);
    expect(T.pairUp(["A", "B", "C", "D", "E"], { A: 0, B: 0, C: 0 }).map((t) => t.length)).toEqual([2, 3]);
    expect(T.pairUp(FOUR, { Ann: 9, Bo: -1, Cy: 0.5 }).map((t) => t.length)).toEqual([2, 2]);
  });
});

describe("seats that changed since the pairs were picked", () => {
  const map = { A: 0, B: 0, C: 1, D: 1, E: 2, F: 2 };
  it("splits up the pair that lost someone, not another one", () => {
    expect(T.pairUp(["A", "C", "D", "E", "F"], map)).toEqual([["E", "F"], ["C", "D", "A"]]);
    expect(T.pairUp(["C", "D", "E", "F"], map)).toEqual([["E", "F"], ["C", "D"]]);
    expect(T.pairUp(["A", "B", "C", "D", "E", "F", "G", "H"], map)).toEqual([["A", "B"], ["C", "D"], ["E", "F"], ["G", "H"]]);
  });
});

describe("a round", () => {
  it("starts every tower at 10 floors and deals played questions last", () => {
    const s = start(FOUR, { avoid: deck.slice(0, 10).map((c) => c.id) });
    expect(s.teamPoints).toEqual([10, 10]);
    expect(s.points).toEqual({ Ann: 10, Bo: 10, Cy: 10, Di: 10 });
    expect(s.phase).toBe("build");
    expect(s.cards.slice(0, 10).every((c) => Number(c.id.slice(3)) >= 10)).toBe(true);
  });

  it("lets only the Builder hide words, and only real ones", () => {
    const s = start();
    expect(T.builderOf(s, 0)).toBe("Ann");
    expect(T.guessersOf(s, 0)).toEqual(["Bo"]);
    expect(T.hide(s, "Ann", [1, 3]).plays[0]!.hidden).toEqual([1, 3]);
    for (const bad of [[1, 1], [10], [-1], [1.5], ["2"], "1", null, undefined]) expect(T.hide(s, "Ann", bad), JSON.stringify(bad)).toBe(s);
    expect(T.hide(s, "Bo", [1])).toBe(s);
    expect(T.hide(s, "Zed", [1])).toBe(s);
    expect(T.lock(s, "Ann", 1)).toBe(s); // nothing hidden
    const all = T.hide(s, "Ann", cells(10));
    expect(T.lock(all, "Ann", 1)).toBe(all); // nothing shown
    const locked = T.lock(T.hide(s, "Ann", [1]), "Ann", 1);
    expect(locked.plays[0]!.locked).toBe(true);
    expect(T.hide(locked, "Ann", [2])).toBe(locked);
  });

  it("moves on as soon as everyone is in, and moves the towers", () => {
    let s = round(start(), [[7, true], [7, false]]);
    expect(s.teamPoints).toEqual([17, 3]);
    expect(s.points).toEqual({ Ann: 17, Bo: 17, Cy: 3, Di: 3 });
    expect(s.history[0]!.plays.map((p) => [p.right, p.change])).toEqual([[true, 7], [false, -7]]);
    s = round(T.next(s, 1), [[1, true], [7, false]]);
    expect(s.teamPoints).toEqual([18, 0]);
    expect(s.history[1]!.plays[1]!.change).toBe(-3); // a tower can't go below the ground
  });

  it("swaps the jobs every round", () => {
    const s = T.next(round(start(), [[1, true], [1, true]]), 1);
    expect([T.builderOf(s, 0), T.builderOf(s, 1)]).toEqual(["Bo", "Di"]);
  });

  it("closes each phase on its clock", () => {
    let s = T.hide(start(), "Cy", cells(10));
    expect(T.tick(s, T.BUILD_MS - 1)).toBe(s);
    s = T.tick(s, T.BUILD_MS);
    expect(s.phase).toBe("guess");
    expect(s.plays.map((p) => p.hidden.length)).toEqual([1, 9]);
    s = T.tick(s, T.BUILD_MS + T.GUESS_MS);
    expect(s.phase).toBe("reveal");
    expect(s.teamPoints).toEqual([9, 1]); // no answer is a wrong answer
    s = T.tick(s, T.BUILD_MS + T.GUESS_MS + T.REVEAL_MS);
    expect([s.phase, s.round]).toEqual(["build", 1]);
  });

  it("takes the first answer on a team of three", () => {
    let s = start(["Ann", "Bo", "Cy"]);
    s = T.lock(T.hide(s, "Ann", [0, 1]), "Ann", 0);
    expect(T.guess(s, "Ann", right(s), 0)).toBe(s);
    expect(T.guess(s, "Bo", "   ", 0)).toBe(s);
    const first = T.guess(s, "Cy", "wrong", 0);
    expect(T.guess(first, "Bo", right(s), 0)).toBe(first);
    expect(first.history[0]!.plays[0]!.guess).toEqual({ by: "Cy", text: "wrong" });
  });
});

describe("answers", () => {
  const card = (answers: string[], not?: string[]): TallCard => ({ id: "to:x", q: words(0), answers, not, src: "https://example.com" });
  it("forgives spelling but not a different answer", () => {
    for (const t of ["saturn", " The Saturn ", "Satrun", "SATURN!"]) expect(T.isRight(card(["Saturn"]), t), t).toBe(true);
    const aus = card(["Australia"], ["Austria"]);
    expect(T.isRight(aus, "Austrailia")).toBe(true);
    expect(T.isRight(aus, "Austria")).toBe(false);
    expect(T.isRight(aus, "Austrria")).toBe(false);
    expect(T.isRight(card(["Iraq"], ["Iran"]), "iran")).toBe(false);
    // A short word is a letter away from too many others, so it has to be spelled right; plurals are fine either way.
    for (const [answer, other] of [["Bat", "cats"], ["Bee", "beer"], ["Corn", "acorn"], ["Golf", "wolf"], ["Rome", "rose"]]) expect(T.isRight(card([answer!]), other), other).toBe(false);
    for (const [answer, same] of [["Owl", "owls"], ["Bats", "bat"], ["Butterfly", "butterflies"], ["Oak", "oaks"], ["Strawberries", "strawberry"]]) expect(T.isRight(card([answer!]), same), same).toBe(true);
    expect(T.isRight(card(["United States", "USA", "America"]), "usa")).toBe(true);
    for (const t of ["", "  ", null, 42, undefined, {}]) expect(T.isRight(card(["Saturn"]), t)).toBe(false);
  });
});

describe("the end", () => {
  const after = (s: T.TallState, a: number, b: number) => T.next(towers(round(s, [[1, true], [1, true]]), a, b), 1);

  it("goes to the first tower at 30, the taller of two, and plays on when level", () => {
    expect(after(start(), 30, 29)).toMatchObject({ done: true, won: [0] });
    expect(after(start(), 31, 33)).toMatchObject({ done: true, won: [1] });
    expect(after(start(), 29, 29)).toMatchObject({ done: false });
    let s = after(start(), 31, 31);
    expect(s).toMatchObject({ done: false, round: 1 });
    for (let i = 1; i < T.MAX_OVERTIME; i++) s = after(s, 31, 31);
    expect(s.done).toBe(false);
    expect(after(s, 31, 31)).toMatchObject({ done: true, won: [0, 1] });
  });

  it("goes to the tallest after 12 rounds", () => {
    let s = start();
    for (let i = 1; i < T.MAX_ROUNDS; i++) { s = after(s, 12, 11); expect(s.done, `round ${i}`).toBe(false); }
    expect(after(s, 12, 11)).toMatchObject({ done: true, won: [0] });
  });

  it("gives two players 8 rounds to reach 30", () => {
    const one = (s: T.TallState, n: number) => T.next(towers(round(s, [[1, true]]), n), 1);
    expect(start(["Ann", "Bo"]).duo).toBe(true);
    expect(one(start(["Ann", "Bo"]), 30)).toMatchObject({ done: true, won: [0] });
    let s = start(["Ann", "Bo"]);
    for (let i = 1; i < T.DUO_ROUNDS; i++) { s = one(s, 20); expect(s.done).toBe(false); }
    expect(one(s, 29)).toMatchObject({ done: true, won: [] });
  });
});

describe("someone leaves", () => {
  const SIX = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo"];
  it("as Builder: the round ends without them and their floors stay", () => {
    let s = T.settle(start(SIX), ["Ann"], 1);
    for (const b of ["Cy", "Ed"]) s = T.lock(T.hide(s, b, [0, 1]), b, 1);
    s = T.settle(s, ["Ann"], 1);
    expect(s.phase).toBe("guess");
    expect(T.guess(s, "Bo", right(s), 1)).toBe(s); // nothing to answer from
    for (const g of ["Di", "Flo"]) s = T.guess(s, g, right(s), 1);
    expect(s.phase).toBe("reveal");
    expect(s.teamPoints).toEqual([10, 12, 12]);
    expect(s.history[0]!.plays[0]).toMatchObject({ voided: true, change: 0 });
    s = T.next(s, 2);
    expect(s.out).toEqual([0]);
    expect(s.teams).toEqual([[], ["Cy", "Di", "Bo"], ["Ed", "Flo"]]);
    expect(s.points.Bo).toBe(12);
  });

  it("as the only Guesser: that round is void, whenever its clock runs out", () => {
    let s = start(SIX);
    for (const b of ["Ann", "Cy", "Ed"]) s = T.lock(T.hide(s, b, [0, 1]), b, 1);
    s = T.settle(s, ["Bo"], 1);
    s = T.tick(s, 1 + T.GUESS_MS);
    expect(s.history[0]!.plays.map((p) => p.change)).toEqual([0, -2, -2]);
  });

  it("after doing their part: the round still doesn't count for their team", () => {
    let s = start(SIX);
    for (const b of ["Ann", "Cy", "Ed"]) s = T.lock(T.hide(s, b, cells(7)), b, 1);
    s = T.settle(s, ["Ann"], 1); // the Builder, once locked in
    expect(T.guess(s, "Bo", right(s), 1)).toBe(s);
    s = T.guess(s, "Di", "nonsense", 1);
    s = T.settle(s, ["Ann", "Di"], 1); // the Guesser, once answered
    s = T.guess(s, "Flo", right(s), 1);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]!.plays.map((p) => [p.change, !!p.voided])).toEqual([[0, true], [0, true], [7, false]]);
  });

  it("leaves a team of three playing while it has a Builder and a Guesser", () => {
    let s = start(["Ann", "Bo", "Cy", "Di", "Ed"]); // Cy, Di, Ed
    for (const b of ["Ann", "Cy"]) s = T.lock(T.hide(s, b, [0, 1]), b, 1);
    s = T.settle(s, ["Di"], 1);
    for (const g of ["Bo", "Ed"]) s = T.guess(s, g, right(s), 1);
    expect(s.teamPoints).toEqual([12, 12]);
  });

  it("can't win once the whole team has gone", () => {
    const s = towers(round(start(SIX), [[1, true], [1, true], [1, true]]), 33, 31, 12);
    expect(T.next(T.settle(s, ["Ann", "Bo"], 1), 1)).toMatchObject({ done: true, won: [1] });
    expect(T.next(T.settle(s, ["Ann"], 1), 1)).toMatchObject({ done: true, won: [0] }); // one of them is still here
  });

  it("joins the other team with the fewest players, then the shortest tower", () => {
    let s = towers(round(start(SIX), [[1, true], [1, true], [1, true]]), 11, 20, 15);
    s = T.next(T.settle(s, ["Ann"], 1), 1);
    expect(s.teams).toEqual([[], ["Cy", "Di"], ["Ed", "Flo", "Bo"]]);
    // Two left alone pair up with each other.
    s = T.next(T.settle(round(start(SIX), [[1, true], [1, true], [1, true]]), ["Ann", "Cy"], 1), 1);
    expect(s.teams).toEqual([[], ["Di", "Bo"], ["Ed", "Flo"]]);
  });

  it("ends when one team, or one player, is left", () => {
    const s = round(start(), [[1, true], [1, true]]);
    expect(T.next(T.settle(s, ["Ann"], 1), 1)).toMatchObject({ done: true, won: [1] });
    expect(T.settle(start(), ["Ann", "Bo", "Cy"], 1)).toMatchObject({ done: true });
    expect(T.settle(start(["Ann", "Bo"]), ["Bo"], 1)).toMatchObject({ done: true, won: [] });
  });
});

describe("what each phone is sent", () => {
  const leaks = (v: unknown, s: T.TallState, hidden: number[]) => {
    const text = JSON.stringify(v), w = s.cards[s.round]!.q.replace("?", "").split(" ");
    return [right(s), s.cards[s.round]!.q, ...hidden.map((i) => w[i]!), ...s.cards.slice(s.round + 1).map((c) => c.answers[0]!)].filter((x) => text.includes(x));
  };
  it("keeps the question from everyone but the Builders", () => {
    const s = T.hide(start(), "Ann", [2, 4]);
    for (const who of ["Bo", "Di", "Zed", null]) expect(leaks(T.redactFor(s, who), s, cells(10)), String(who)).toEqual([]);
    expect(T.redactFor(s, "Bo")).toMatchObject({ role: "guess", team: 0, q: null, answer: null, shown: null });
    expect(T.redactFor(s, "Ann")).toMatchObject({ role: "build", answer: right(s), hidden: [2, 4], stake: 2, seed: 0 });
    expect(T.redactFor(s, "Ann").q).toHaveLength(10);
    expect(T.redactFor(s, "Cy").hidden).toEqual([]); // never another team's gamble
  });

  it("gives a Guesser the shown words in place, and the rest nothing", () => {
    let s = T.lock(T.hide(start(), "Ann", [0, 2]), "Ann", 0);
    expect(T.redactFor(s, "Bo").shown).toBeNull();
    expect(T.redactFor(s, "Di").locked).toEqual(["Ann"]);
    s = T.lock(T.hide(s, "Cy", [1]), "Cy", 0);
    const v = T.redactFor(s, "Bo"), i = s.cards[0]!.id.slice(3);
    expect(v.shown).toEqual([null, `bravo${i}`, null, `delta${i}`, `echo${i}`, `foxtrot${i}`, `golf${i}`, `hotel${i}`, `india${i}`, `juliet${i}?`]);
    expect(v.stake).toBe(2);
    expect(leaks(v, s, [0, 2])).toEqual([]);
    for (const who of ["Zed", null]) expect(leaks(T.redactFor(s, who), s, cells(10))).toEqual([]);
    s = T.guess(s, "Bo", "my secret guess", 0);
    for (const who of ["Ann", "Cy", "Di", null]) expect(JSON.stringify(T.redactFor(s, who))).not.toContain("my secret guess");
    expect(T.redactFor(s, "Bo").myGuess).toBe("my secret guess");
  });

  it("opens everything at the reveal, but never the next questions", () => {
    const s = round(start(), [[3, true], [2, false]]), v = T.redactFor(s, null);
    expect(v.history[0]).toMatchObject({ q: s.cards[0]!.q, answer: right(s) });
    expect(JSON.stringify(v)).not.toContain(s.cards[1]!.answers[0]!);
    expect(v.total).toBe(T.MAX_ROUNDS);
  });
});
