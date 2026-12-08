import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, leaveRoom, sanitizeSetup, snapshot, startRoom } from "./playRooms";
import type { TRState } from "../shared/topicDraft/formats/toprung";
import { bundledCategories } from "../shared/topicDraft/trivia";
import type { QuizData } from "../shared/topicDraft/trivia/types";

const POOL = "superheroes";
// One life unless a test says otherwise, so a wrong answer ends a climb as the older tests expect.
const climb = (opts: any = {}, top: any = {}) => ({ format: "toprung", pool: POOL, opts: { trLives: 1, ...opts }, ...top });

function seated(names: string[], setup: any = climb(), quiz?: QuizData) {
  const made = createRoom(setup, names[0]!, quiz) as any;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as any).seat.token;
  return { r: made.room, toks };
}
function running(names: string[], setup: any = climb(), quiz?: QuizData) {
  const made = seated(names, setup, quiz);
  expect(startRoom(made.r, made.toks[names[0]!])).toEqual({ ok: true });
  return made;
}
const state = (r: any) => r.state as TRState;
/** The question `p` is answering on this rung (the spare if they swapped). */
const qOf = (r: any, p: string) => (state(r).climbers[p]!.swapped ? state(r).spares[state(r).rung - 1]! : state(r).questions[state(r).rung - 1]!);
const right = (r: any, p: string) => qOf(r, p).answer;
const wrong = (r: any, p: string) => qOf(r, p).options.find((o) => o !== qOf(r, p).answer)!;

beforeEach(() => _rooms.clear());

describe("Top Rung setup", () => {
  it("takes a trivia topic, titles the game, and has no teams or drinking", () => {
    const s = sanitizeSetup({ format: "toprung", pool: POOL, opts: { teams: 2, drinking: true, elimination: true } })!;
    expect(s).not.toBeNull();
    expect(s.mission.title).toMatch(/^Top Rung: /);
    expect(s.opts.teams).toBe(0);
    expect(s.opts.drinking).toBe(false);
    expect(s.opts.elimination).toBeUndefined();
  });

  it("refuses a topic with no trivia", () => {
    expect(sanitizeSetup({ format: "toprung", pool: "gadgets" })).toBeNull();
  });

  it("keeps lives between 1 and 5, 3 when unset", () => {
    expect(sanitizeSetup({ format: "toprung", pool: POOL, opts: {} })!.opts.trLives).toBe(3);
    expect(sanitizeSetup({ format: "toprung", pool: POOL, opts: { trLives: 9 } })!.opts.trLives).toBe(5);
    expect(sanitizeSetup({ format: "toprung", pool: POOL, opts: { trLives: 1 } })!.opts.trLives).toBe(1);
  });
});

describe("Top Rung hidden info", () => {
  /** No seat's snapshot names the answer, a later question or any spare while asking. */
  function noLeaks(r: any, toks: Record<string, string>) {
    expect(state(r).phase).toBe("ask");
    const answer = state(r).questions[state(r).rung - 1]!.answer;
    const later = state(r).questions.slice(state(r).rung).map((q) => q.q);
    const spares = state(r).spares.filter((q): q is NonNullable<typeof q> => !!q).map((q) => q.q);
    for (const tok of [...Object.values(toks), "nobody"]) {
      const json = JSON.stringify(snapshot(r, tok));
      expect(json).not.toContain(`"answer":${JSON.stringify(answer)}`);
      expect(json).not.toContain(`"right":${JSON.stringify(answer)}`);
      for (const t of [...later, ...spares]) expect(json).not.toContain(JSON.stringify(t).slice(1, -1));
      expect(json).not.toContain('"questions"');
      expect(json).not.toContain('"spares"');
    }
  }

  it("a 2-seat room starts on the bundled questions and never sends the answer while asking", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    expect(state(r).questions).toHaveLength(12);
    expect(state(r).seed).not.toBe(0);
    noLeaks(r, toks);
    act(r, toks.Ann!, { type: "answer", choice: right(r, "Ann") });
    noLeaks(r, toks); // one pick in: still hidden from Bob, and Ann's pick is blanked for him
    expect((snapshot(r, toks.Bob!).state as any).climbers.Ann.pick).toBeNull();
    expect((snapshot(r, toks.Bob!).state as any).seed).toBe(0);
    expect(snapshot(r, toks.Bob!).setup!.seed).toBe(0);
  });

  it("a server bank in setup.quiz never reaches a seat, while playing or once done", () => {
    const { r, toks } = running(["Ann", "Bob"], climb(), { categories: bundledCategories(POOL) });
    expect(r.setup.quiz).toBeTruthy();
    noLeaks(r, toks);
    expect(snapshot(r, toks.Ann!).setup!.quiz).toBeUndefined();
    act(r, toks.Ann!, { type: "answer", choice: wrong(r, "Ann") });
    act(r, toks.Bob!, { type: "answer", choice: wrong(r, "Bob") });
    act(r, toks.Ann!, { type: "next" });
    expect(r.status).toBe("done");
    expect(snapshot(r, toks.Ann!).setup!.quiz).toBeUndefined();
    expect(snapshot(r, toks.Ann!).setup!.seed).toBe(0);
  });
});

describe("Top Rung in a room", () => {
  it("both seats answer, the room reveals, and only the host moves to rung 2", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    expect(act(r, toks.Ann!, { type: "answer", choice: right(r, "Ann") })).toEqual({ ok: true });
    expect(state(r).phase).toBe("ask");
    expect(act(r, toks.Bob!, { type: "answer", choice: right(r, "Bob") })).toEqual({ ok: true });
    expect(state(r).phase).toBe("reveal");
    expect(act(r, toks.Bob!, { type: "next" })).toMatchObject({ ok: false });
    expect(act(r, toks.Ann!, { type: "next" })).toEqual({ ok: true });
    expect(state(r).rung).toBe(2);
    expect(state(r).phase).toBe("ask");
    expect(state(r).points).toEqual({ Ann: 100, Bob: 100 });
  });

  it("walk and lifelines go through the room", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    expect(act(r, toks.Ann!, { type: "lifeline", kind: "cut" })).toEqual({ ok: true });
    expect(state(r).climbers.Ann!.hidden).toHaveLength(2);
    expect(act(r, toks.Ann!, { type: "lifeline", kind: "cut" })).toMatchObject({ ok: false });
    expect(act(r, toks.Ann!, { type: "lifeline", kind: "bogus" })).toMatchObject({ ok: false });
    expect(act(r, toks.Bob!, { type: "walk" })).toEqual({ ok: true });
    expect(state(r).climbers.Bob!.status).toBe("walked");
  });

  it("a seat that leaves mid-climb walks", () => {
    const { r, toks } = running(["Ann", "Bob", "Cy"]);
    act(r, toks.Ann!, { type: "answer", choice: right(r, "Ann") });
    act(r, toks.Bob!, { type: "answer", choice: right(r, "Bob") });
    act(r, toks.Cy!, { type: "answer", choice: right(r, "Cy") });
    act(r, toks.Ann!, { type: "next" });
    expect(state(r).rung).toBe(2);
    leaveRoom(r, toks.Cy!);
    expect(state(r).climbers.Cy!.status).toBe("walked");
    expect(state(r).points.Cy).toBe(100);
  });

  it("records the top scorer as the winner and remembers the questions asked", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    act(r, toks.Bob!, { type: "answer", choice: wrong(r, "Bob") });
    for (let i = 0; i < 20 && r.status === "playing"; i++) {
      if (state(r).phase === "ask") act(r, toks.Ann!, { type: "answer", choice: right(r, "Ann") });
      act(r, toks.Ann!, { type: "next" });
    }
    expect(r.status).toBe("done");
    expect(state(r).points.Ann).toBe(10000);
    expect(r.played.at(-1)).toMatchObject({ format: "toprung", winner: "Ann" });
    expect(r.seen.filter((k: string) => k.startsWith("tr:"))).toHaveLength(12);
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    expect(r.setup.opts.avoid).toHaveLength(12);
    expect(r.setup.opts.avoid.every((k: string) => k.startsWith("tr:"))).toBe(true);
  });

  it("a finished game records its bank's categories, so the trivia bank skips them on a rematch", () => {
    const bank = bundledCategories(POOL);
    const { r, toks } = running(["Ann", "Bob"], climb(), { categories: bank });
    act(r, toks.Ann!, { type: "answer", choice: wrong(r, "Ann") });
    act(r, toks.Bob!, { type: "answer", choice: wrong(r, "Bob") });
    act(r, toks.Ann!, { type: "next" });
    expect(r.status).toBe("done");
    for (const c of bank) expect(r.seen).toContain(`cat:${c.name}`);
    expect(r.seen.some((k: string) => k.startsWith("tr:"))).toBe(true);
  });
});
