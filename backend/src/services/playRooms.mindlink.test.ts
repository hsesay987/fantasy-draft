import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, leaveRoom, sanitizeSetup, setRoomJudge, setScreen, snapshot, startRoom, startTournament, tickRooms, type RoomJudge } from "./playRooms";
import { seenKeys, type MLState, type MLView } from "../shared/topicDraft/formats/mindlink";
import { JUDGE_MS } from "../shared/topicDraft/mindlink/rules";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];
type Snap = { me: string | null; state: MLView; setup: { seed: number; mission: { title: string }; opts: { avoid: string[] } } };
const snap = (r: Room, tok: string | null) => snapshot(r, tok) as unknown as Snap;

const ml = (opts: Record<string, unknown> = {}) => ({ format: "mindlink", pool: "words", opts });

function seated(names: string[], setup: unknown = ml()) {
  const made = createRoom(setup, names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  return { r: made.room, toks };
}
function running(names: string[], setup: unknown = ml()) {
  const made = seated(names, setup);
  expect(startRoom(made.r, made.toks[names[0]!])).toEqual({ ok: true });
  return made;
}
const state = (r: Room) => r.state as MLState;
/** Puts known words in play, so test answers are never echoes of a dealt word. */
function known(r: Room) {
  r.state = { ...state(r), words: ["Ocean", "Sky"], used: ["Ocean", "Sky"] };
}

/** Everyone listed answers, then locks. */
function round(r: Room, toks: Record<string, string>, answers: Record<string, string>) {
  r.answerAt = undefined;
  for (const [n, text] of Object.entries(answers)) expect(act(r, toks[n]!, { type: "answer", text })).toEqual({ ok: true });
  for (const n of Object.keys(answers)) act(r, toks[n]!, { type: "lock" });
}

function fakeJudge() {
  const calls: { items: { category: string; a: string; b: string }[]; resolve: (v: { same: boolean; source?: string }[]) => void }[] = [];
  const j: RoomJudge = { judge: (items) => new Promise((resolve) => { calls.push({ items, resolve }); }) };
  return { j, calls };
}
const flush = () => new Promise((res) => setTimeout(res, 0));

beforeEach(() => {
  _rooms.clear();
  setRoomJudge(null);
});
afterEach(() => vi.restoreAllMocks());

describe("Mind Link setup", () => {
  it("clamps the options, titles the game, and has no teams, drinking or elimination", () => {
    const s = sanitizeSetup(ml({ mlWords: 9, mlMode: "nope", mlStart: "x", drinking: true, teams: 2, elimination: true }))!;
    expect(s.mission.title).toBe("Mind Link");
    expect(s.opts.mlWords).toBe(5);
    expect(s.opts.mlMode).toBe("team");
    expect(s.opts.mlStart).toBe("random");
    expect(s.opts.drinking).toBe(false);
    expect(s.opts.teams).toBe(0);
    expect(s.opts.elimination).toBeUndefined();
    const d = sanitizeSetup(ml())!;
    expect(d.opts.mlWords).toBe(2);
    expect(sanitizeSetup(ml({ mlWords: 1 }))!.opts.mlWords).toBe(2);
    const p = sanitizeSetup(ml({ mlMode: "points", mlStart: "typed", mlWords: 3 }))!;
    expect([p.opts.mlMode, p.opts.mlStart, p.opts.mlWords]).toEqual(["points", "typed", 3]);
    expect(sanitizeSetup({ format: "mindlink", pool: "food" })).toBeNull();
  });
  it("starts with two players, dealing the asked word count", () => {
    const { r } = running(["Ann", "Bob"], ml({ mlWords: 3 }));
    expect(state(r).phase).toBe("answer");
    expect(state(r).words).toHaveLength(3);
    expect(state(r).mode).toBe("team");
  });
  it("typed start words wait in the start phase", () => {
    const { r } = running(["Ann", "Bob"], ml({ mlStart: "typed", mlMode: "points" }));
    expect(state(r).phase).toBe("start");
    expect(state(r).mode).toBe("points");
  });
});

describe("Mind Link hidden info", () => {
  it("no seat sees another seat's text, the deck, the seed or the room's avoid list", () => {
    const { r, toks } = seated(["Ann", "Bob"]);
    r.seen = ["ml:zebrawordx", "sl:other"];
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    expect(r.setup!.opts.avoid).toEqual(["ml:zebrawordx"]);
    r.answerAt = undefined;
    act(r, toks.Ann!, { type: "answer", text: "Quixotical" });
    const deck = state(r).deck.filter((w) => w !== "Ann" && w !== "Bob").slice(0, 40);
    expect(deck.length).toBeGreaterThan(0);
    for (const tok of [toks.Bob!, "nobody"]) {
      const s = snap(r, tok);
      const json = JSON.stringify(s);
      expect(json).not.toContain("Quixotical");
      expect(json).not.toContain("ml:");
      expect(json).not.toContain('"deck"');
      expect(s.setup.seed).toBe(0);
      const stateJson = JSON.stringify(s.state);
      for (const w of deck) expect(stateJson).not.toContain(JSON.stringify(w));
    }
    expect(snap(r, toks.Ann!).state.mine).toBe("Quixotical");
    expect(snap(r, toks.Bob!).state.answered).toBe(1);
    expect(JSON.stringify(snap(r, toks.Ann!))).not.toContain("ml:");
  });
  it("keeps the avoid list and the seed out once the game is done", () => {
    const { r, toks } = seated(["Ann", "Bob"]);
    r.seen = ["ml:zebrawordx"];
    startRoom(r, toks.Ann!);
    known(r);
    round(r, toks, { Ann: "Water", Bob: "Water" });
    act(r, toks.Ann!, { type: "next" });
    expect(r.status).toBe("done");
    const s = snap(r, toks.Bob!);
    expect(s.setup.seed).toBe(0);
    expect(s.setup.opts.avoid).toEqual([]);
  });
});

describe("Mind Link actions", () => {
  it("answers are text, capped and rate limited", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    expect(act(r, toks.Ann!, { type: "answer", text: 5 })).toEqual({ ok: false, error: "Type an answer" });
    expect(act(r, toks.Ann!, { type: "answer", text: "x".repeat(41) })).toEqual({ ok: false, error: "That answer is too long" });
    r.answerAt = undefined;
    for (let i = 0; i < 10; i++) expect(act(r, toks.Ann!, { type: "answer", text: `a${i}` })).toEqual({ ok: true });
    expect(act(r, toks.Ann!, { type: "answer", text: "a10" })).toEqual({ ok: false, error: "Slow down" });
  });
  it("only the host moves the reveal on, also from a screen", () => {
    const { r, toks } = seated(["Ann", "Bob", "Cy"]);
    expect(setScreen(r, toks.Ann!, true)).toEqual({ ok: true });
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    expect(state(r).players).toEqual(["Bob", "Cy"]);
    known(r);
    round(r, toks, { Bob: "Water", Cy: "Rain" });
    expect(state(r).phase).toBe("reveal");
    expect(act(r, toks.Bob!, { type: "next" })).toEqual({ ok: false, error: "Only the host can move on" });
    expect(act(r, toks.Ann!, { type: "next" })).toEqual({ ok: true });
    expect(state(r).round).toBe(1);
  });
  it("more groups than words go to an anonymous vote, which closes once everyone voted", () => {
    const { r, toks } = running(["Ann", "Bob", "Cy"]);
    known(r);
    round(r, toks, { Ann: "Water", Bob: "Rain", Cy: "Cloud" });
    expect(state(r).phase).toBe("vote");
    const v = snap(r, toks.Ann!).state;
    expect([...v.candidates].sort()).toEqual(["Cloud", "Rain", "Water"]);
    expect(v.history).toEqual([]);
    expect(JSON.stringify(v)).not.toContain('"answers"');
    expect(act(r, toks.Ann!, { type: "vote", picks: ["Water", "Rain"] })).toEqual({ ok: true });
    expect(act(r, toks.Bob!, { type: "vote", picks: ["Water"] })).toEqual({ ok: true });
    expect(act(r, toks.Cy!, { type: "vote", picks: ["Rain"] })).toEqual({ ok: true });
    expect(state(r).phase).toBe("reveal");
    expect([...state(r).history[0]!.next].sort()).toEqual(["Rain", "Water"]);
  });
  it("a vote's picks must be a list of at most five", () => {
    const { r, toks } = running(["Ann", "Bob", "Cy"]);
    known(r);
    round(r, toks, { Ann: "Water", Bob: "Rain", Cy: "Cloud" });
    expect(state(r).phase).toBe("vote");
    expect(act(r, toks.Ann!, { type: "vote", picks: "Water" })).toEqual({ ok: false, error: "Pick from the list" });
    expect(act(r, toks.Ann!, { type: "vote" })).toEqual({ ok: false, error: "Pick from the list" });
    expect(act(r, toks.Ann!, { type: "vote", picks: ["Water", "Rain", "Cloud", "Water", "Rain", "Cloud"] })).toEqual({ ok: false, error: "Pick from the list" });
    expect(act(r, toks.Ann!, { type: "vote", picks: ["Water", "Rain", "Cloud", "Water", "Rain"] })).toEqual({ ok: true });
  });
  it("a seat that leaves mid-answer doesn't block the close", () => {
    const { r, toks } = running(["Ann", "Bob", "Cy"]);
    known(r);
    round(r, toks, { Ann: "Water", Bob: "Water" });
    expect(state(r).phase).toBe("answer");
    leaveRoom(r, toks.Cy!);
    expect(state(r).phase).toBe("reveal");
    expect(state(r).gone).toEqual(["Cy"]);
    expect(state(r).history[0]!.linked).toBe(true);
  });
  it("finishes, recording the game and the words the chain used", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    round(r, toks, { Ann: "Water", Bob: "water" });
    expect(state(r).won).toBe(true);
    act(r, toks.Ann!, { type: "next" });
    expect(r.status).toBe("done");
    expect(r.played.at(-1)).toMatchObject({ format: "mindlink", winner: null, linked: true }); // one team: played together, and linked
    const keys = seenKeys(state(r));
    expect(keys).toContain("ml:ocean");
    for (const k of keys) expect(r.seen).toContain(k);
  });
  it("points mode records the top scorer, or nobody on a tie", () => {
    const { r, toks } = running(["Ann", "Bob", "Cy"], ml({ mlMode: "points" }));
    known(r);
    round(r, toks, { Ann: "Water", Bob: "Water", Cy: "Rain" });
    expect(state(r).phase).toBe("reveal");
    r.state = { ...state(r), round: 7, points: { Ann: 3, Bob: 1, Cy: 0 } };
    act(r, toks.Ann!, { type: "next" });
    expect(r.status).toBe("done");
    expect(r.played.at(-1)).toMatchObject({ format: "mindlink", winner: "Ann" });
  });
});

describe("Mind Link judge", () => {
  it("asks about close calls between group leads; a same verdict merges them", async () => {
    const { j, calls } = fakeJudge();
    setRoomJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    expect(state(r).phase).toBe("judge");
    tickRooms(Date.now() + 100);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.items).toEqual([{ category: "Link for: Ocean, Sky", a: "Blue", b: "Bluue" }]);
    calls[0]!.resolve([{ same: true }]);
    await flush();
    expect(state(r).phase).toBe("reveal");
    expect(state(r).history[0]!.groups).toHaveLength(1);
    expect(state(r).history[0]!.unchecked).toBeUndefined();
    expect(state(r).won).toBe(true);
  });
  it("with no judge, the round reveals at once, the close call kept apart", () => {
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    expect(state(r).phase).toBe("reveal"); // no tick: nothing waited for JUDGE_MS
    expect(state(r).history[0]!.groups).toHaveLength(2);
    expect(state(r).history[0]!.unchecked).toBe(true);
    expect(state(r).won).toBe(false);
  });
  it("a judge that never answers is cut off at JUDGE_MS", async () => {
    const { j } = fakeJudge();
    setRoomJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    const t0 = Date.now();
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    await flush();
    expect(state(r).phase).toBe("judge");
    tickRooms(t0 + JUDGE_MS + 200);
    expect(state(r).phase).toBe("reveal");
    expect(state(r).history[0]!.groups).toHaveLength(2);
    expect(state(r).history[0]!.unchecked).toBe(true);
  });
  it("a fallback verdict counts as different and ends the phase at once", async () => {
    setRoomJudge({ judge: async (items) => items.map(() => ({ same: true, source: "fallback" })) });
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    await flush();
    expect(state(r).phase).toBe("reveal");
    expect(state(r).history[0]!.groups).toHaveLength(2);
    expect(state(r).history[0]!.unchecked).toBe(true);
  });
  it("a judge that fails ends the phase at once", async () => {
    setRoomJudge({ judge: () => Promise.reject(new Error("down")) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    await flush();
    expect(state(r).phase).toBe("reveal");
    expect(state(r).history[0]!.groups).toHaveLength(2);
    expect(state(r).history[0]!.unchecked).toBe(true);
  });
  it("shares the room's hourly cap: over it, nothing is asked and the phase ends at once", () => {
    const { j, calls } = fakeJudge();
    setRoomJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    r.judgeAt = Array.from({ length: 140 }, () => Date.now());
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    expect(calls).toHaveLength(0);
    expect(state(r).phase).toBe("reveal");
    expect(state(r).history[0]!.unchecked).toBe(true);
  });
  it("a verdict that arrives while paused lands on resume", async () => {
    const { j, calls } = fakeJudge();
    setRoomJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    expect(act(r, toks.Ann!, { type: "pause" })).toEqual({ ok: true });
    calls[0]!.resolve([{ same: true }]);
    await flush();
    expect(state(r).phase).toBe("judge");
    expect(act(r, toks.Ann!, { type: "resume" })).toEqual({ ok: true });
    expect(state(r).phase).toBe("reveal");
    expect(state(r).history[0]!.groups).toHaveLength(1);
  });
  it("a late verdict after the clock ended the phase is dropped", async () => {
    const { j, calls } = fakeJudge();
    setRoomJudge(j);
    const { r, toks } = running(["Ann", "Bob"]);
    known(r);
    const t0 = Date.now();
    round(r, toks, { Ann: "Blue", Bob: "Bluue" });
    tickRooms(t0 + JUDGE_MS + 200);
    expect(state(r).phase).toBe("reveal");
    calls[0]!.resolve([{ same: true }]);
    await flush();
    expect(state(r).history[0]!.groups).toHaveLength(2);
  });
});

describe("Mind Link tournaments", () => {
  it("a tournament slot plays in points mode", () => {
    const { r, toks } = seated(["Ann", "Bob"], ml({ mlMode: "team" }));
    expect(startTournament(r, toks.Ann!, [{ format: "mindlink", pools: ["words"] }, "insync"])).toEqual({ ok: true });
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    expect(state(r).mode).toBe("points");
    expect(r.setup!.opts.mlMode).toBe("points");
  });
  it("a tournament game awards by points", () => {
    const { r, toks } = seated(["Ann", "Bob", "Cy"], ml());
    startTournament(r, toks.Ann!, ["mindlink", "insync"]);
    startRoom(r, toks.Ann!);
    known(r);
    round(r, toks, { Ann: "Water", Bob: "Water", Cy: "Rain" });
    r.state = { ...state(r), round: 7 };
    act(r, toks.Ann!, { type: "next" });
    expect(r.tournament!.games[0]!.awards).toEqual({ Ann: 5, Bob: 5, Cy: 2 });
  });
});
