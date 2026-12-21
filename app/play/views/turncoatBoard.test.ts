import { describe, expect, it } from "vitest";
import * as T from "../../topicDraft/formats/turncoat";
import { coated, COATS, tcClock, tcPhase, tcSpeaker, verdict } from "./turncoatBoard";

const question = { id: "tc:x", q: "Do you tell them?", a: "Tell them", b: "Keep quiet" };
const round = { question, turncoat: "Cy", picks: { Cy: "a" as const }, votes: {}, caught: true, gained: {} };

describe("Turncoat's board", () => {
  it("names the phase and runs its clock", () => {
    const s = { round: 1, total: 3, phase: "open" as const, phaseAt: 100, done: false };
    expect(tcPhase(s)).toBe("Round 2 of 3 · Argue it out");
    expect(tcClock(s)).toEqual({ deadline: 100 + T.OPEN_MS, total: T.OPEN_MS });
    expect(tcPhase({ ...s, done: true })).toBe("Final scores");
    expect(tcClock({ ...s, done: true })).toBeNull();
  });
  it("has a speaker only while someone makes their case", () => {
    const s = { order: ["Cy", "Di"], speaker: 1, done: false };
    expect(tcSpeaker({ ...s, phase: "case" })).toBe("Di");
    expect(tcSpeaker({ ...s, phase: "open" })).toBeNull();
  });
  it("says what the turncoat argued and what they really picked", () => {
    expect(verdict(round)).toEqual({ title: "Caught! It was Cy", line: 'Argued "Keep quiet". Really picked "Tell them".' });
    expect(verdict({ ...round, caught: false }).title).toBe("Cy got away with it");
    expect(verdict({ ...round, calledOff: "left" }).line).toContain("they left");
    expect(verdict({ ...round, turncoat: null, picks: {}, calledOff: "picks" }).title).toBe("Round called off");
  });
  it("dresses a player in their side's coat", () => {
    expect(coated(0, "a").pal.b).toBe(COATS.a);
    expect(coated(0).pal.b).not.toBe(COATS.b);
  });
});
