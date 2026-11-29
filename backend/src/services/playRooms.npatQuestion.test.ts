import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, QUESTION_JUDGE_PER_HOUR, sanitizeSetup, setGame, setNpatHistory, setNpatJudge, setPaused, snapshot, startRoom, startTournament, type NpatRoomJudge } from "./playRooms";
import type { DigState, DigView } from "../shared/topicDraft/formats/npatDig";
import { questionByText } from "../shared/topicDraft/npat/questions";
import { DIG_ANSWER_MS, QUESTION_DEFAULT_ROUNDS, QUESTION_MAX_ROUNDS, REEL_MS, VERDICT_MS } from "../shared/topicDraft/npat/rules";
import type { NpatHistoryStore } from "./npatHistory.service";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];

const qs = (opts: Record<string, unknown> = {}) => ({ format: "npat", pool: "questions", pools: ["questions"], opts: { npatStyle: "question", npatRounds: 3, ...opts } });

function running(names: string[], setup: unknown = qs()) {
  const made = createRoom(setup, names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks[names[0]!]!)).toEqual({ ok: true });
  return { r: made.room, toks };
}
const state = (r: Room) => r.state as DigState;
const view = (r: Room, tok: string | null) => (snapshot(r, tok) as unknown as { state: DigView }).state;
const flush = () => new Promise((res) => setTimeout(res, 0));

function fakeJudge() {
  const calls: { items: { category: string; letter: string; text: string }[]; resolve: (v: unknown[]) => void }[] = [];
  const j: NpatRoomJudge = { judge: (items) => new Promise((resolve) => { calls.push({ items, resolve: resolve as never }); }) };
  return { j, calls };
}

function askRound(r: Room, toks: Record<string, string>, answers: Record<string, string>) {
  if (state(r).phase === "reel") expect(act(r, toks[state(r).players[0]!]!, { type: "next" })).toEqual({ ok: true });
  expect(state(r).phase).toBe("ask");
  r.answerAt = undefined;
  for (const [n, text] of Object.entries(answers)) expect(act(r, toks[n]!, { type: "answer", text })).toEqual({ ok: true });
  for (const n of state(r).players) act(r, toks[n]!, { type: "lock" });
}

beforeEach(() => {
  _rooms.clear();
  setNpatHistory(null);
  setNpatJudge(null);
});
afterEach(() => vi.restoreAllMocks());

describe("NPAT question setup", () => {
  it("keeps the style, plays from the question bank whatever topics came, and clamps the rounds", () => {
    const s = sanitizeSetup(qs())!;
    expect(s.opts.npatStyle).toBe("question");
    expect(s.pools).toEqual(["questions"]);
    expect(s.mission.title).toBe("NPAT: Questions");
    expect(sanitizeSetup({ ...qs(), pools: ["classic"] })!.pools).toEqual(["questions"]);
    expect(sanitizeSetup(qs({ npatRounds: 99 }))!.opts.npatRounds).toBe(QUESTION_MAX_ROUNDS);
    expect(sanitizeSetup(qs({ npatRounds: undefined }))!.opts.npatRounds).toBe(QUESTION_DEFAULT_ROUNDS);
    expect(sanitizeSetup({ format: "npat", pool: "nope", opts: { npatStyle: "question" } })).toBeNull();
  });

  it("starts with one bank question and one letter per round", () => {
    const { r } = running(["Ann", "Bob"]);
    const s = state(r);
    expect(s).toMatchObject({ phase: "reel", cat: 0 });
    expect(s.categories).toHaveLength(3);
    for (const q of s.categories) expect(questionByText(q)).toBeTruthy();
    expect(s.letters).toHaveLength(3);
    expect(view(r, null).categories).toEqual(["", "", ""]); // nothing shown before the first reel ends
  });
});

describe("NPAT question rounds", () => {
  it("asks the judge with the question as the category, and scores by rarity: shared halves, rejected 0", async () => {
    const { j, calls } = fakeJudge();
    setNpatJudge(j);
    const { r, toks } = running(["Ann", "Bob", "Cy", "Dee"]);
    const L = () => state(r).letter;
    act(r, toks.Ann!, { type: "next" });
    askRound(r, toks, { Ann: `${L()}ucket`, Bob: `${L()}UCKET`, Cy: `${L()}ikini`, Dee: `${L()}lorp` });
    expect(state(r).phase).toBe("judge");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.items.map((x) => x.category)).toEqual(Array(4).fill(state(r).categories[0]));
    calls[0]!.resolve([{ ok: true, niche: 90, source: "ai" }, { ok: true, niche: 90, source: "ai" }, { ok: true, niche: 0, source: "ai" }, { ok: false, niche: 0, source: "ai" }]);
    await flush();
    expect(state(r).phase).toBe("verdict");
    expect(state(r).points).toEqual({ Ann: 30, Bob: 30, Cy: 10, Dee: 0 }); // a rare shared answer: 60 halved
    act(r, toks.Ann!, { type: "next" });
    expect(state(r)).toMatchObject({ phase: "reel", cat: 1, letter: state(r).letters![1] });
  });

  it("remembers the questions and letters, and records nothing in the answer history", async () => {
    const calls: unknown[] = [];
    const h: NpatHistoryStore = { async load() {}, async record(...a) { calls.push(a); }, lookup: () => null };
    setNpatHistory(h);
    const { r, toks } = running(["Ann", "Bob"]);
    for (let i = 0; i < 100 && r.status === "playing"; i++) {
      if (state(r).phase === "ask") askRound(r, toks, { Ann: `${state(r).letter}ucket` });
      else act(r, toks.Ann!, { type: "next" });
    }
    expect(r.status).toBe("done");
    expect(state(r).points.Ann).toBe(30); // unchecked fallback: 10 a round
    const s = state(r);
    for (const q of s.categories) expect(r.seen).toContain(`nq:${questionByText(q)!.id}`);
    for (const l of s.letters!) expect(r.seen).toContain(`np:${l}`);
    await flush();
    expect(calls).toEqual([]);
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    // The rematch is told to avoid every question and letter just played, whatever the seed draws.
    for (const q of s.categories) expect(r.setup!.opts.avoid).toContain(`nq:${questionByText(q)!.id}`);
    for (const l of s.letters!) expect(r.setup!.opts.avoid).toContain(`np:${l}`);
    expect(state(r).categories.some((q) => s.categories.includes(q))).toBe(false);
  });

  it("plays as a tournament game from a Questions slot", () => {
    const made = createRoom(qs(), "Ann") as Made;
    const r = made.room;
    const toks = { Ann: made.seat.token, Bob: (joinRoom(r.code, "Bob") as Made).seat.token };
    expect(startTournament(r, toks.Ann, [{ format: "npat", pools: ["questions"] }, { format: "npat", pools: ["classic"] }])).toEqual({ ok: true });
    expect(setGame(r, toks.Ann, qs())).toEqual({ ok: true });
    expect(startRoom(r, toks.Ann)).toEqual({ ok: true });
    for (let i = 0; i < 100 && r.status === "playing"; i++) {
      if (state(r).phase === "ask") askRound(r, toks, { Ann: `${state(r).letter}ucket` });
      else act(r, toks.Ann, { type: "next" });
    }
    const aw = r.tournament!.games[0]!.awards!;
    expect(aw.Ann).toBeGreaterThan(aw.Bob!);
  });
});

describe("NPAT question judge budget and pause", () => {
  /** Host skips the reel; Ann answers with the letter and everyone locks: the round goes to the judge. */
  const toJudge = (r: Room, toks: Record<string, string>) => askRound(r, toks, { Ann: `${state(r).letter}ucket` });

  it("has its own hourly budget, big enough for 12-round games back to back for an hour", () => {
    const { j, calls } = fakeJudge();
    setNpatJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    r.judgeAt = new Array(60).fill(Date.now() - 1000); // a dig's hourly cap already spent
    r.questionJudgeAt = new Array(QUESTION_JUDGE_PER_HOUR - 1).fill(Date.now() - 1000);
    expect(QUESTION_JUDGE_PER_HOUR).toBeGreaterThanOrEqual(Math.ceil(3_600_000 / (REEL_MS + DIG_ANSWER_MS + VERDICT_MS)));
    toJudge(r, toks);
    expect(calls).toHaveLength(1); // the last call of the hour still goes
    act(r, toks.Ann!, { type: "next" });
    act(r, toks.Ann!, { type: "next" });
    toJudge(r, toks);
    expect(state(r)).toMatchObject({ phase: "judge", cat: 1 });
    expect(calls).toHaveLength(1); // over the cap: the tick's fallback decides
  });

  it("asks the judge again after a pause swallowed its verdict", async () => {
    const { j, calls } = fakeJudge();
    setNpatJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    toJudge(r, toks);
    expect(calls).toHaveLength(1);
    expect(setPaused(r, toks.Ann!, true)).toEqual({ ok: true });
    calls[0]!.resolve([{ ok: true, niche: 0, source: "ai" }]);
    await flush();
    expect(state(r).phase).toBe("judge"); // dropped while paused
    expect(setPaused(r, toks.Ann!, false)).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    calls[1]!.resolve([{ ok: false, niche: 0, reason: "not a thing", source: "ai" }]);
    await flush();
    expect(state(r).phase).toBe("verdict");
    expect(state(r).results.Ann![0]).toMatchObject({ status: "ai-no", reason: "not a thing" });
  });
});
