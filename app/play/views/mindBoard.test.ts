import { describe, expect, it } from "vitest";
import type { MLRound, MLView } from "../../topicDraft/formats/mindlink";
import { ANSWER_MS, MAX_ROUNDS, START_MS, VOTE_MS } from "../../topicDraft/mindlink/rules";
import { chainRows, mlClock, mlHeadline, mlPhase, mlRanked, revealGroups } from "./mindBoard";

const round = (o: Partial<MLRound> = {}): MLRound => ({
  words: ["Ocean", "Sky"], answers: {}, groups: [], echo: [], blank: [], judged: [], gained: {}, linked: false, next: [], voted: false, ...o,
});

function view(o: Partial<MLView> = {}): MLView {
  return {
    players: ["Ann", "Ben", "Cat", "Dan"], gone: [], mode: "team", count: 2, start: "random", phase: "answer", phaseAt: 1000, startedAt: 0,
    round: 0, words: ["Ocean", "Sky"], used: ["Ocean", "Sky"], locked: [], candidates: [], won: false, done: false,
    history: [], points: { Ann: 0, Ben: 0, Cat: 0, Dan: 0 }, mine: "", myVote: [], answered: 0, voted: 0, ...o,
  };
}

describe("chainRows", () => {
  it("lists round-1 words first, then the round in play", () => {
    const s = view({ round: 1, words: ["Blue", "Water"], history: [round({ next: ["Blue", "Water"] })] });
    expect(chainRows(s)).toEqual([{ round: 1, words: ["Ocean", "Sky"] }, { round: 2, words: ["Blue", "Water"] }]);
  });
  it("adds no row of its own once the round is in history (reveal)", () => {
    const s = view({ phase: "reveal", history: [round()] });
    expect(chainRows(s)).toEqual([{ round: 1, words: ["Ocean", "Sky"] }]);
  });
  it("keeps the round being voted on (hidden from history) in the chain", () => {
    expect(chainRows(view({ phase: "vote" }))).toEqual([{ round: 1, words: ["Ocean", "Sky"] }]);
  });
  it("is empty before the start words are picked", () => {
    expect(chainRows(view({ phase: "start", words: [], used: [] }))).toEqual([]);
    expect(chainRows(view({ phase: "vote", words: [], used: [] }))).toEqual([]);
  });
});

describe("revealGroups", () => {
  const r = round({
    answers: { Ann: "Blue", Ben: "blue", Cat: "Wave", Dan: "sky", Eve: "" },
    groups: [{ lead: "Blue", spellings: ["Blue", "blue"], members: ["Ann", "Ben"] }, { lead: "Wave", spellings: ["Wave"], members: ["Cat"] }],
    echo: ["Dan"], blank: ["Eve"],
  });
  it("tags a 2+ group match, a 1-player group solo, an echo used and a blank blank, biggest first", () => {
    expect(revealGroups(r)).toEqual([
      { word: "Blue", players: ["Ann", "Ben"], tag: "match" },
      { word: "Wave", players: ["Cat"], tag: "solo" },
      { word: "sky", players: ["Dan"], tag: "used" },
      { word: "", players: ["Eve"], tag: "blank" },
    ]);
  });
  it("groups echoes of the same word and puts a bigger row first", () => {
    const g = revealGroups({ ...r, answers: { ...r.answers, Eve: "Sky", Fay: "Ocean" }, echo: ["Dan", "Eve", "Fay"], blank: [] });
    expect(g[0]).toEqual({ word: "Blue", players: ["Ann", "Ben"], tag: "match" });
    expect(g[1]).toEqual({ word: "sky", players: ["Dan", "Eve"], tag: "used" });
    expect(g.map((x) => x.tag)).toEqual(["match", "used", "solo", "used"]);
  });
});

describe("board lines", () => {
  it("names the round, the vote and the reveal", () => {
    expect(mlPhase(view())).toBe(`Round 1 of ${MAX_ROUNDS}`);
    expect(mlPhase(view({ phase: "judge" }))).toBe(`Round 1 of ${MAX_ROUNDS} · Checking close calls`);
    expect(mlPhase(view({ phase: "vote" }))).toBe(`Round 1 of ${MAX_ROUNDS} · Vote`);
    expect(mlPhase(view({ phase: "reveal" }))).toBe(`Round 1 of ${MAX_ROUNDS} · Reveal`);
    expect(mlPhase(view({ phase: "start", words: [] }))).toBe("Start words");
    expect(mlPhase(view({ phase: "vote", words: [] }))).toBe("Start words · Vote");
    expect(mlPhase(view({ done: true }))).toBe("Final scores");
  });
  it("clocks the start, the answer and the vote only", () => {
    expect(mlClock(view({ phase: "start" }))).toEqual({ deadline: 1000 + START_MS, total: START_MS });
    expect(mlClock(view())).toEqual({ deadline: 1000 + ANSWER_MS, total: ANSWER_MS });
    expect(mlClock(view({ phase: "vote" }))).toEqual({ deadline: 1000 + VOTE_MS, total: VOTE_MS });
    expect(mlClock(view({ phase: "judge" }))).toBeNull();
    expect(mlClock(view({ phase: "reveal" }))).toBeNull();
    expect(mlClock(view({ done: true }))).toBeNull();
  });
  it("heads the result by mode", () => {
    expect(mlHeadline(view({ done: true, won: true, history: [round(), round({ linked: true })] }))).toBe("Linked in 2 rounds!");
    expect(mlHeadline(view({ done: true, won: true, history: [round({ linked: true })] }))).toBe("Linked in 1 round!");
    expect(mlHeadline(view({ done: true, history: [round()] }))).toBe("No link this time");
    const pts = view({ mode: "points", done: true, points: { Ann: 3, Ben: 3, Cat: 1, Dan: 0 } });
    expect(mlHeadline(pts)).toBe("It's a tie!");
    expect(mlHeadline({ ...pts, points: { ...pts.points, Ben: 2 } })).toBe("Ann wins!");
    expect(mlRanked(pts).map((r) => r.place)).toEqual([1, 1, 3, 4]);
  });
});
