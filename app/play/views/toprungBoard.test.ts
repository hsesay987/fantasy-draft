import { describe, expect, it } from "vitest";
import type { Climber, TRView } from "../../topicDraft/formats/toprung";
import { LADDER } from "../../topicDraft/toprung/ladder";
import { ladderRows, rungOutcome, trHeadline, trPhase } from "./toprungBoard";

const climber = (status: Climber["status"], pick: string | null = null): Climber => ({ status, used: [], hidden: [], poll: null, swapped: false, pick });

/** Ann fell at rung 6, Bob walked at rung 3, Cy is on rung 7, Di is at the top. */
function view(over: Partial<TRView> = {}): TRView {
  return {
    players: ["Ann", "Bob", "Cy", "Di"], topic: "Films", rung: 7, total: 12, answeredCount: 0, swapReady: true, question: null,
    climbers: { Ann: climber("fell"), Bob: climber("walked"), Cy: climber("climbing"), Di: climber("top") },
    points: { Ann: 500, Bob: 200, Cy: 1200, Di: 10000 },
    phase: "ask", phaseAt: 0, startedAt: 0, done: false, seed: 0,
    history: [
      { rung: 3, answer: "a", picks: { Ann: "a", Cy: "a" }, fell: [], walked: ["Bob"] },
      { rung: 6, answer: "b", picks: { Ann: "c", Cy: "b" }, fell: ["Ann"], walked: [] },
    ],
    ...over,
  };
}

describe("ladderRows", () => {
  it("lists rung 12 first and the ground last", () => {
    const rows = ladderRows(view());
    expect(rows).toHaveLength(13);
    expect(rows[0]!.rung).toBe(12);
    expect(rows[12]!.rung).toBe(0);
    expect(rows.map((r) => r.rung)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("marks rungs 4 and 8 as ledges and pays each rung from the ladder", () => {
    const rows = ladderRows(view());
    expect(rows.filter((r) => r.ledge).map((r) => r.rung)).toEqual([8, 4]);
    expect(rows.find((r) => r.rung === 12)!.points).toBe(LADDER[11]);
    expect(rows.find((r) => r.rung === 0)!.points).toBe(0);
  });

  it("puts a faller on their ledge, a walker on the last rung cleared, a climber on the current rung and the top on 12", () => {
    const at = (rung: number) => ladderRows(view()).find((r) => r.rung === rung)!.here;
    expect(at(4)).toEqual(["Ann"]);
    expect(at(2)).toEqual(["Bob"]);
    expect(at(7)).toEqual(["Cy"]);
    expect(at(12)).toEqual(["Di"]);
  });

  it("drops a faller with no ledge to the ground, and a walker on this rung one below it", () => {
    const s = view({
      rung: 3,
      climbers: { Ann: climber("fell"), Bob: climber("walked"), Cy: climber("climbing"), Di: climber("climbing") },
      history: [{ rung: 2, answer: "a", picks: { Ann: "b" }, fell: ["Ann"], walked: [] }],
    });
    const at = (rung: number) => ladderRows(s).find((r) => r.rung === rung)!.here;
    expect(at(0)).toEqual(["Ann"]);
    expect(at(2)).toEqual(["Bob"]); // walked while rung 3 is still being asked
    expect(at(3)).toEqual(["Cy", "Di"]);
  });
});

describe("trPhase", () => {
  it("says the rung while asking, Reveal after, and Final scores at the end", () => {
    expect(trPhase(view())).toBe("Rung 7 of 12");
    expect(trPhase(view({ phase: "reveal" }))).toBe("Reveal");
    expect(trPhase(view({ done: true }))).toBe("Final scores");
  });
});

describe("rungOutcome", () => {
  it("splits the last rung into who climbed, fell and walked", () => {
    expect(rungOutcome(view({ phase: "reveal" }))).toEqual({ rung: 6, answer: "b", climbed: ["Cy"], fell: ["Ann"], walked: [] });
    expect(rungOutcome(view())).toBeNull();
  });
});

describe("trHeadline", () => {
  it("names a single winner, or calls a tie", () => {
    expect(trHeadline(view({ done: true }))).toBe("Di wins!");
    expect(trHeadline(view({ done: true, points: { Ann: 500, Bob: 500, Cy: 0, Di: 0 } }))).toBe("It's a tie!");
  });
});
