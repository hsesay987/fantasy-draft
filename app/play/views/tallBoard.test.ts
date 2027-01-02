import { describe, expect, it } from "vitest";
import type { RoundPlay, TallRound } from "../../topicDraft/formats/tallorder";
import { boldest, floorsOf, headline, pairName, revealRows, toClock, toPhase } from "./tallBoard";

const play = (team: number, n: number, right: boolean, o: Partial<RoundPlay> = {}): RoundPlay => ({ team, builder: "A", hidden: Array.from({ length: n }, (_, i) => i), guess: { by: "B", text: "x" }, right, change: right ? n : -n, ...o });
const round = (...plays: RoundPlay[]): TallRound => ({ q: "one two three four five six seven eight nine ten?", answer: "Yes", plays });
const teams = [["Ann", "Bo"], ["Cy", "Di"], ["Ed", "Flo", "Gus"]];

describe("Tall Order board", () => {
  it("names the phase and runs its clock", () => {
    const at = (phase: "build" | "guess" | "reveal", done = false) => toPhase({ phase, round: 2, done });
    expect([at("build"), at("guess"), at("reveal"), at("reveal", true)]).toEqual(["Round 3 · Hide words", "Round 3 · Guess", "Round 3 · The reveal", "Final towers"]);
    expect(toClock({ phase: "build", phaseAt: 100, done: false })).toEqual({ deadline: 30_100, total: 30_000 });
    expect(toClock({ phase: "reveal", phaseAt: 100, done: false })).toEqual({ deadline: 15_100, total: 15_000 });
    expect(toClock({ phase: "reveal", phaseAt: 100, done: true })).toBeNull();
  });

  it("names a team by its players", () => {
    expect(teams.map(pairName)).toEqual(["Ann & Bo", "Cy & Di", "Ed, Flo & Gus"]);
  });

  it("lists the boldest gamble first, with voided teams last", () => {
    const rows = revealRows(round(play(0, 3, true), play(1, 8, false), play(2, 9, false, { voided: true, change: 0, guess: null })), teams);
    expect(rows.map((r) => [r.name, r.stake])).toEqual([["Cy & Di", 8], ["Ann & Bo", 3], ["Ed, Flo & Gus", 9]]);
    expect(rows[1]!.words.slice(0, 5)).toEqual([null, null, null, "four", "five"]);
  });

  it("headlines the round", () => {
    expect(headline(round(play(0, 3, true), play(1, 8, true)), teams)).toBe("Cy & Di hid 8 and got it");
    expect(headline(round(play(0, 5, true), play(1, 5, true)), teams)).toBe("Everyone got it");
    expect(headline(round(play(0, 3, false), play(1, 8, false)), teams)).toBe("Nobody got it");
    expect(headline(round(play(0, 3, true)), [teams[0]!])).toBe("Got it with 3 hidden");
    expect(headline(round(play(0, 3, false)), [teams[0]!])).toBe("Not this time");
  });

  it("finds the boldest right answer of the game", () => {
    expect(boldest([round(play(0, 3, true)), round(play(1, 9, false), play(0, 7, true))])).toMatchObject({ team: 0, stake: 7, round: 1 });
    expect(boldest([round(play(0, 3, false))])).toBeNull();
  });

  it("marks the floors that just went up or came down", () => {
    expect(floorsOf(3, 2)).toEqual(["", "new", "new"]);
    expect(floorsOf(1, -2)).toEqual(["", "lost", "lost"]);
    expect(floorsOf(2, 0)).toEqual(["", ""]);
  });
});
