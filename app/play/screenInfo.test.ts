import { describe, expect, it } from "vitest";
import { screenBoard, screenClock, screenInfo } from "./screenInfo";
import { DEFAULT_OPTS, type GameSetup } from "./types";
import * as IM from "../topicDraft/formats/imposter";
import * as V from "../topicDraft/formats/vote";
import * as PK from "../topicDraft/formats/pecking";
import * as TR from "../topicDraft/formats/toprung";
import { REVEAL_MS as NP_REVEAL_MS, VOTE_MS as NP_VOTE_MS } from "../topicDraft/npat/rules";
import { JUDGE_MS as SL_JUDGE_MS, REVEAL_MS as SL_REVEAL_MS, SPEAK_MS as SL_SPEAK_MS, WORD_MS as SL_WORD_MS } from "../topicDraft/sayless/rules";

const players = ["Ann", "Bob", "Cy", "Di"];
const setup = (format: string, opts: Partial<GameSetup["opts"]> = {}) => ({ format, pool: "x", players, opts: { ...DEFAULT_OPTS, ...opts } }) as unknown as GameSetup;
const st = (o: Record<string, unknown>) => ({ players, phaseAt: 1000, done: false, ...o }) as never;

describe("screenInfo turn", () => {
  it("Imposter: the clue giver in the clue phase, nobody in the vote", () => {
    const clue = st({ phase: "clue", order: ["Cy", "Ann", "Bob", "Di"], clues: [{ by: "Cy", text: "x" }], rounds: 2 });
    expect(screenInfo(setup("imposter"), clue)).toEqual({ turn: "Ann", phase: "Clues · round 1 of 2" });
    expect(screenInfo(setup("imposter"), st({ phase: "vote", order: players, clues: [], rounds: 1 })).turn).toBeNull();
  });
  it("Imposter question mode: the question number and whether it's answering or talking", () => {
    const q = (o: Record<string, unknown>) => st({ mode: "question", order: players, clues: [], rounds: 2, answers: [{}, {}], ...o });
    expect(screenInfo(setup("imposter"), q({ phase: "answer" }))).toEqual({ turn: null, phase: "Question 2 of 2 · Answer" });
    expect(screenInfo(setup("imposter"), q({ phase: "talk" })).phase).toBe("Question 2 of 2 · Talk it out");
    expect(screenInfo(setup("imposter"), q({ phase: "talk", talk: false })).phase).toBe("Question 2 of 2 · Read the answers");
    expect(screenInfo(setup("imposter"), q({ phase: "vote" })).phase).toBe("Vote for the imposter");
    expect(screenClock(setup("imposter"), q({ phase: "talk", talk: false }))).toEqual({ deadline: 1000 + IM.READ_MS, total: IM.READ_MS });
  });
  it("In-Sync: the giver while giving and tuning, nobody on the reveal", () => {
    const s = (phase: string) => st({ phase, giverAt: 5, round: 1, pairs: [{}, {}, {}] });
    expect(screenInfo(setup("insync"), s("clue"))).toEqual({ turn: "Bob", phase: "Round 2 of 3 · Clue" });
    expect(screenInfo(setup("insync"), s("tune")).turn).toBe("Bob");
    expect(screenInfo(setup("insync"), s("reveal")).turn).toBeNull();
  });
  it("Vowel Play: the buzzer while they speak and are judged, nobody while guessing", () => {
    const s = (phase: string) => st({ phase, buzzer: phase === "guess" ? null : "Di", round: 0, total: 10, answer: "say", mode: "first", history: [], points: {} });
    expect(screenInfo(setup("vowelplay"), s("guess"))).toEqual({ turn: null, phase: "Name 1 of 10 · Buzz in" });
    expect(screenInfo(setup("vowelplay"), s("speak"))).toEqual({ turn: "Di", phase: "Name 1 of 10 · Say it" });
    expect(screenInfo(setup("vowelparty"), s("judge")).turn).toBe("Di");
  });
  it("Party Trivia: the buzzer when buzz mode sets one, else nobody", () => {
    const s = (buzzer?: string) => st({ phase: "question", round: 2, total: 8, questions: [], ...(buzzer ? { buzzer } : {}) });
    expect(screenInfo(setup("partytrivia"), s())).toEqual({ turn: null, phase: "Question 3 of 8" });
    expect(screenInfo(setup("partytrivia"), s("Cy")).turn).toBe("Cy");
  });
  it("vote games and Mafia have no single turn", () => {
    expect(screenInfo(setup("vote"), st({ phase: "guess", round: 0, total: 5 }))).toEqual({ turn: null, phase: "Card 1 of 5 · Read the room" });
    expect(screenInfo(setup("mafia"), st({ phase: "talk", night: 2 }))).toEqual({ turn: null, phase: "Day 2 · Talk" });
  });
  it("Pecking Order: the question kind while asking, Answer on the reveal, Final scores at the end", () => {
    const rank = { kind: "rank", list: "l", title: "T", stat: "S", size: 50, item: "Nile" };
    const name = { kind: "name", list: "l", title: "T", stat: "S", size: 50, at: 7, choices: [] };
    const s = (q: unknown, o: Record<string, unknown> = {}) => st({ phase: "question", round: 1, total: 6, questions: [rank, q], answers: {}, taken: [], points: {}, history: [], ...o });
    expect(screenInfo(setup("pecking"), s(rank))).toEqual({ turn: null, phase: "Question 2 of 6 · Where does it rank?" });
    expect(screenInfo(setup("pecking"), s(name))).toEqual({ turn: null, phase: "Question 2 of 6 · Who's at #7?" });
    expect(screenInfo(setup("pecking"), s(name, { phase: "reveal" }))).toEqual({ turn: null, phase: "Question 2 of 6 · Answer" });
    expect(screenInfo(setup("pecking"), s(name, { done: true }))).toEqual({ turn: null, phase: "Final scores" });
  });
  it("Say Less: the describer's turn through every phase, Final scores at the end", () => {
    const turns = [{ describer: "Bob", team: null }, { describer: "Cy", team: null }, { describer: "Di", team: null }, { describer: "Ann", team: null }];
    const s = (phase: string, o: Record<string, unknown> = {}) => st({ phase, turn: 1, turns, total: 4, buzzer: phase === "clue" ? null : "Di", clues: [], points: {}, teamPoints: [], teams: null, history: [], wordAt: 500, ...o });
    expect(screenInfo(setup("sayless"), s("clue"))).toEqual({ turn: "Cy", phase: "Turn 2 of 4 · Describing" });
    expect(screenInfo(setup("sayless"), s("speak"))).toEqual({ turn: "Cy", phase: "Turn 2 of 4 · Say it" });
    expect(screenInfo(setup("sayless"), s("judge"))).toEqual({ turn: "Cy", phase: "Turn 2 of 4 · Right or wrong?" });
    expect(screenInfo(setup("sayless"), s("reveal"))).toEqual({ turn: "Cy", phase: "Turn 2 of 4 · Reveal" });
    expect(screenInfo(setup("sayless"), s("reveal", { done: true }))).toEqual({ turn: null, phase: "Final scores" });
  });
  it("NPAT: the round, then the letter while writing, the category on its reveal, the vote and the round results", () => {
    const s = (phase: string, o: Record<string, unknown> = {}) => st({ phase, round: 1, rounds: 3, letter: "B", cat: 2, categories: ["name", "place", "animal", "thing"], points: {}, teamPoints: [], teams: null, history: [], roundMs: 60_000, ...o });
    expect(screenInfo(setup("npat"), s("write"))).toEqual({ turn: null, phase: "Round 2 of 3 · Letter B · Writing" });
    expect(screenInfo(setup("npat"), s("reveal"))).toEqual({ turn: null, phase: "Round 2 of 3 · Reveal: Animal" });
    expect(screenInfo(setup("npat"), s("reveal", { cat: 0, categories: ["pokemon"] }))).toEqual({ turn: null, phase: "Round 2 of 3 · Reveal: Pokémon" });
    expect(screenInfo(setup("npat"), s("vote"))).toEqual({ turn: null, phase: "Round 2 of 3 · Vote" });
    expect(screenInfo(setup("npat"), s("summary"))).toEqual({ turn: null, phase: "Round 2 of 3 · Round results" });
    expect(screenInfo(setup("npat"), s("summary", { done: true }))).toEqual({ turn: null, phase: "Final scores" });
  });
  it("nobody's turn once the game is done", () => {
    expect(screenInfo(setup("imposter"), st({ phase: "done", done: true, order: players, clues: [], rounds: 1 })).turn).toBeNull();
  });
});

describe("screenClock", () => {
  it("runs from the phase start for the header's games, and leaves the rest to their board", () => {
    expect(screenClock(setup("imposter"), st({ phase: "vote" }))).toEqual({ deadline: 1000 + IM.VOTE_MS, total: IM.VOTE_MS });
    expect(screenClock(setup("vote"), st({ phase: "guess" }))).toEqual({ deadline: 1000 + V.GUESS_MS, total: V.GUESS_MS });
    expect(screenClock(setup("partytrivia"), st({ phase: "question" }))).toBeNull();
    expect(screenClock(setup("imposter"), st({ phase: "done", done: true }))).toBeNull();
    expect(screenClock(setup("pecking"), st({ phase: "question" }))).toEqual({ deadline: 1000 + PK.QUESTION_MS, total: PK.QUESTION_MS });
    expect(screenClock(setup("pecking"), st({ phase: "reveal" }))).toEqual({ deadline: 1000 + PK.REVEAL_MS, total: PK.REVEAL_MS });
    expect(screenClock(setup("sayless"), st({ phase: "clue", wordAt: 400 }))).toEqual({ deadline: 400 + SL_WORD_MS, total: SL_WORD_MS });
    expect(screenClock(setup("sayless"), st({ phase: "speak", wordAt: 400 }))).toEqual({ deadline: 1000 + SL_SPEAK_MS, total: SL_SPEAK_MS });
    expect(screenClock(setup("sayless"), st({ phase: "judge", wordAt: 400 }))).toEqual({ deadline: 1000 + SL_JUDGE_MS, total: SL_JUDGE_MS });
    expect(screenClock(setup("sayless"), st({ phase: "reveal", wordAt: 400 }))).toEqual({ deadline: 1000 + SL_REVEAL_MS, total: SL_REVEAL_MS });
    expect(screenClock(setup("sayless"), st({ phase: "reveal", done: true }))).toBeNull();
    expect(screenClock(setup("npat"), st({ phase: "write", roundMs: 45_000 }))).toEqual({ deadline: 1000 + 45_000, total: 45_000 });
    expect(screenClock(setup("npat"), st({ phase: "vote", roundMs: 45_000 }))).toEqual({ deadline: 1000 + NP_VOTE_MS, total: NP_VOTE_MS });
    expect(screenClock(setup("npat"), st({ phase: "reveal", roundMs: 45_000 }))).toEqual({ deadline: 1000 + NP_REVEAL_MS, total: NP_REVEAL_MS });
    expect(screenClock(setup("npat"), st({ phase: "summary", roundMs: 45_000 }))).toEqual({ deadline: 1000 + NP_REVEAL_MS, total: NP_REVEAL_MS });
    expect(screenClock(setup("npat"), st({ phase: "summary", done: true }))).toBeNull();
  });
});

describe("screenBoard", () => {
  it("lists every player with the last card's gain, and marks who left", () => {
    const s = st({ phase: "reveal", showVotes: true, points: { Ann: 3, Bob: 1 }, history: [{ gained: { Ann: 2 } }] });
    const b = screenBoard(setup("vote"), s, ["Di"])!;
    expect(b.rows.map((r) => [r.name, r.score, r.last, r.left])).toEqual([["Ann", 3, 2, undefined], ["Bob", 1, undefined, undefined], ["Cy", 0, undefined, undefined], ["Di", 0, undefined, true]]);
    expect(b.teams).toBeUndefined();
  });
  it("hides a vote game's scores while Show votes is off, and shows them at the end", () => {
    expect(screenBoard(setup("vote"), st({ phase: "vote", showVotes: false, points: {}, history: [] }))).toBeNull();
    expect(screenBoard(setup("vote"), st({ phase: "reveal", showVotes: false, points: { Ann: 1 }, history: [], done: true }))).not.toBeNull();
  });
  it("adds team standings from the host's teams", () => {
    const b = screenBoard(setup("imposter", { teams: 2, teamMap: { Ann: 0, Bob: 0, Cy: 1, Di: 1 } }), st({ phase: "done", points: { Cy: 2, Di: 2, Ann: 1 } }))!;
    expect(b.teams!.map((t) => [t.name, t.score])).toEqual([["Blue team", 4], ["Red team", 1]]);
    expect(b.rows.find((r) => r.name === "Cy")!.team).toBe(1);
  });
  it("Party Trivia keeps its own team points", () => {
    const b = screenBoard(setup("partytrivia"), st({ phase: "question", points: { Ann: 100 }, teams: [["Ann", "Bob"], ["Cy", "Di"]], teamPoints: [50, 200], questions: [] }))!;
    expect(b.teams!.map((t) => [t.name, t.score])).toEqual([["Blue team", 200], ["Red team", 50]]);
  });
  it("In-Sync shows the group score; Mafia shows no board", () => {
    expect(screenBoard(setup("insync"), st({ score: 7 }))).toEqual({ rows: [], teams: [{ name: "Group score", score: 7 }] });
    expect(screenBoard(setup("mafia"), st({ phase: "night" }))).toBeNull();
  });
  it("Pecking Order: rows from points, the reveal's gain with the closest bonus, and team totals", () => {
    const last = { scores: { Ann: { guess: 3, points: 80, bonus: true }, Bob: { guess: 9, points: 0, bonus: false } } };
    const s = (phase: string) => st({ phase, round: 0, questions: [], points: { Ann: 100, Bob: 40, Cy: 5 }, history: [last] });
    const reveal = screenBoard(setup("pecking"), s("reveal"))!;
    expect(reveal.rows.map((r) => [r.name, r.score, r.last])).toEqual([["Ann", 100, 80 + PK.CLOSEST_BONUS], ["Bob", 40, undefined], ["Cy", 5, undefined], ["Di", 0, undefined]]);
    expect(screenBoard(setup("pecking"), s("question"))!.rows.every((r) => r.last === undefined)).toBe(true);
    const teamed = screenBoard(setup("pecking", { teams: 2, teamMap: { Ann: 0, Bob: 1, Cy: 1, Di: 0 } }), s("question"))!;
    expect(teamed.teams!.map((t) => [t.name, t.score])).toEqual([["Red team", 100], ["Blue team", 45]]);
  });
  it("Say Less: rows from points, what the word just paid (bonus in, guard losses out), and the engine's team points", () => {
    const h = { word: "Owl", par: 2, describer: "Ann", clues: ["night", "bird"], winner: "Bob", points: 2, bonus: 3, guarded: { Cy: 1 } };
    const s = (phase: string, o: Record<string, unknown> = {}) => st({ phase, points: { Ann: 5, Bob: 2, Cy: 0 }, teams: null, teamPoints: [], history: [h], ...o });
    const reveal = screenBoard(setup("sayless"), s("reveal"))!;
    expect(reveal.rows.map((r) => [r.name, r.score, r.last])).toEqual([["Ann", 5, 5], ["Bob", 2, 2], ["Cy", 0, undefined], ["Di", 0, undefined]]);
    expect(reveal.teams).toBeUndefined();
    expect(screenBoard(setup("sayless"), s("clue"))!.rows.every((r) => r.last === undefined)).toBe(true);
    const teamed = screenBoard(setup("sayless"), s("clue", { teams: [["Ann", "Cy"], ["Bob", "Di"]], teamPoints: [5, 2] }))!;
    expect(teamed.teams!.map((t) => [t.name, t.score])).toEqual([["Red team", 5], ["Blue team", 2]]);
    expect(teamed.rows.find((r) => r.name === "Di")!.team).toBe(1);
  });
  it("NPAT: rows from points, what the category just paid on its reveal, and the engine's team points", () => {
    const a = (points: number) => ({ text: "x", entry: "x", status: "ok", tier: "common", points, shared: false });
    const round = { letter: "B", answers: { Ann: [a(10), a(60)], Bob: [a(30), a(0)], Cy: [a(10), a(10)] } };
    const s = (phase: string, o: Record<string, unknown> = {}) => st({ phase, cat: 1, round: 0, rounds: 2, categories: ["name", "place"], points: { Ann: 70, Bob: 30, Cy: 20 }, teams: null, teamPoints: [], history: [round], ...o });
    const reveal = screenBoard(setup("npat"), s("reveal"))!;
    expect(reveal.rows.map((r) => [r.name, r.score, r.last])).toEqual([["Ann", 70, 60], ["Bob", 30, undefined], ["Cy", 20, 10], ["Di", 0, undefined]]);
    expect(reveal.teams).toBeUndefined();
    expect(screenBoard(setup("npat"), s("summary"))!.rows.every((r) => r.last === undefined)).toBe(true);
    const teamed = screenBoard(setup("npat"), s("write", { teams: [["Ann", "Cy"], ["Bob", "Di"]], teamPoints: [80, 30] }))!;
    expect(teamed.teams!.map((t) => [t.name, t.score])).toEqual([["Red team", 80], ["Blue team", 30]]);
    expect(teamed.rows.find((r) => r.name === "Di")!.team).toBe(1);
  });
  it("Head to head counts words won", () => {
    const b = screenBoard(setup("vowelplay"), st({ mode: "duel", players: ["Ann", "Bob"], points: {}, history: [{ winner: "Bob" }, { winner: "Bob" }, { winner: null }] }))!;
    expect(b.rows.map((r) => r.score)).toEqual([0, 2]);
  });
});

describe("NPAT dig on the screen", () => {
  const dig = setup("npat", { npatStyle: "dig" });
  const d = (o: Record<string, unknown>) => st({ phase: "ask", cat: 0, categories: ["name", "place", "animal", "thing", "food"], letter: "B", points: { Ann: 30, Bob: 0, Cy: 10, Di: 0 }, results: {}, teams: null, teamPoints: [], ...o });

  it("names the category and step, runs the 20 s clock, and says Final depths at the end", () => {
    expect(screenInfo(dig, d({ cat: 2 }))).toEqual({ turn: null, phase: "Category 3 of 5 · Animal · B · Answering" });
    expect(screenInfo(dig, d({ done: true }))).toEqual({ turn: null, phase: "Final depths" });
    expect(screenClock(dig, d({}))).toEqual({ deadline: 1000 + 20_000, total: 20_000 });
  });

  it("shows this category's points on the board only at the verdict", () => {
    const results = { Ann: [{ points: 30 }], Bob: [{ points: 0 }], Cy: [{ points: 10 }], Di: [] };
    const v = screenBoard(dig, d({ phase: "verdict", results }))!;
    expect(v.rows.find((r) => r.name === "Ann")).toMatchObject({ score: 30, last: 30 });
    expect(v.rows.find((r) => r.name === "Bob")!.last).toBeUndefined();
    expect(screenBoard(dig, d({ results }))!.rows.every((r) => r.last === undefined)).toBe(true);
  });
});

describe("Dodge on the screen", () => {
  const dg = setup("dodge");
  const d = (o: Record<string, unknown>) => st({ phase: "answer", round: 1, number: 2, total: 4, points: { Ann: 2, Bob: -1 }, history: [], ...o });
  it("names the chosen player and the phase, with the answer clock", () => {
    expect(screenInfo(dg, d({}))).toEqual({ turn: "Bob", phase: "Round 2 of 4 · Bob is chosen · Answering" });
    expect(screenClock(dg, d({}))!.deadline).toBe(1000 + 20_000);
    expect(screenInfo(dg, d({ done: true })).turn).toBeNull();
  });
  it("shows totals, below zero included, and the reveal's gains", () => {
    const b = screenBoard(dg, d({ phase: "reveal", history: [{ gained: { Ann: 2, Bob: -1, Cy: 1, Di: 0 } }] }))!;
    expect(b.rows.map((r) => [r.name, r.score, r.last])).toEqual([["Ann", 2, 2], ["Bob", -1, undefined], ["Cy", 0, 1], ["Di", 0, undefined]]);
  });
});

describe("Top Rung on the screen", () => {
  const tr = setup("toprung");
  const t = (o: Record<string, unknown>) => st({ phase: "ask", rung: 3, total: 12, points: { Ann: 300, Bob: 0, Cy: 100, Di: 200 }, climbers: {}, history: [], ...o });
  it("says the rung and nobody's turn, with the answer clock", () => {
    expect(screenInfo(tr, t({}))).toEqual({ turn: null, phase: "Rung 3 of 12" });
    expect(screenInfo(tr, t({ phase: "reveal" }))).toEqual({ turn: null, phase: "Reveal" });
    expect(screenClock(tr, t({}))).toEqual({ deadline: 1000 + TR.ANSWER_MS, total: TR.ANSWER_MS });
  });
  it("shows rows from points", () => {
    expect(screenBoard(tr, t({}))!.rows.map((r) => [r.name, r.score])).toEqual([["Ann", 300], ["Bob", 0], ["Cy", 100], ["Di", 200]]);
  });
});

describe("Mind Link on the screen", () => {
  const ml = setup("mindlink");
  const m = (o: Record<string, unknown>) => st({ phase: "answer", round: 1, words: ["Ocean", "Sky"], mode: "team", points: { Ann: 3, Bob: 1, Cy: 0, Di: 0 }, history: [], ...o });
  it("says the round and nobody's turn, with clocks for answering and voting only", () => {
    expect(screenInfo(ml, m({}))).toEqual({ turn: null, phase: "Round 2 of 8" });
    expect(screenInfo(ml, m({ phase: "vote" })).phase).toBe("Round 2 of 8 · Vote");
    expect(screenClock(ml, m({}))).toEqual({ deadline: 1000 + 30_000, total: 30_000 });
    expect(screenClock(ml, m({ phase: "vote" }))).toEqual({ deadline: 1000 + 15_000, total: 15_000 });
    expect(screenClock(ml, m({ phase: "reveal" }))).toBeNull();
  });
  it("shows a board in points mode only, with the reveal's gains", () => {
    expect(screenBoard(ml, m({}))).toBeNull();
    const b = screenBoard(ml, m({ mode: "points", phase: "reveal", history: [{ gained: { Ann: 1, Bob: 1, Cy: 0, Di: 0 } }] }))!;
    expect(b.rows.map((r) => [r.name, r.score, r.last])).toEqual([["Ann", 3, 1], ["Bob", 1, 1], ["Cy", 0, undefined], ["Di", 0, undefined]]);
  });
});
