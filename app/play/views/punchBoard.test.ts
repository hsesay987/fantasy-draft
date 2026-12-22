import { describe, expect, it } from "vitest";
import type { PunchRound } from "../../topicDraft/formats/punchline";
import { answerRows, headline, plClock, plPhase } from "./punchBoard";

const round: PunchRound = {
  card: { id: "pl:a001", kind: "answer", text: "A bad name for a boat" },
  answers: { Ann: "Sinky", Bo: "Wet", Cy: "Hole" }, order: ["Cy", "Ann", "Bo"], struck: ["Cy"],
  votes: { Bo: "Ann", Cy: "Ann", Ann: "Bo" }, top: ["Ann"], gained: { Ann: 4, Bo: 1 },
};

describe("Punch Line board", () => {
  it("sorts answers by votes with struck ones last, and names the winner", () => {
    expect(answerRows(round).map((r) => [r.author, r.votes, r.gained, r.top, r.struck])).toEqual([["Ann", 2, 4, true, false], ["Bo", 1, 1, false, false], ["Cy", 0, 0, false, true]]);
    expect(headline(round)).toBe("Ann wins the round");
    expect(headline({ ...round, top: ["Ann", "Bo"] })).toBe("A tie: Ann and Bo");
    expect(headline({ ...round, card: { ...round.card, kind: "who" } })).toBe("The room picked Ann");
    expect(headline({ ...round, calledOff: true })).toBe("Not enough answers");
  });

  it("phase line and clock follow the card", () => {
    const s = { round: 0, total: 3, phase: "vote" as const, done: false, phaseAt: 100, cards: [{ id: "w", kind: "who" as const, text: "Who here?" }] };
    expect(plPhase(s)).toBe("Round 1 of 3 · Name someone");
    expect(plClock(s)).toEqual({ deadline: 20_100, total: 20_000 });
    expect(plClock({ ...s, done: true })).toBeNull();
  });
});
