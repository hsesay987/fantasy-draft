import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, leaveRoom, sanitizeSetup, snapshot, startRoom, startTournament } from "./playRooms";
import * as T from "../shared/topicDraft/formats/turncoat";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];
const setup = (opts: Record<string, unknown> = {}) => ({ format: "turncoat", pool: "everyday", opts });
const state = (r: Room) => r.state as T.TurncoatState;
const view = (r: Room, t: string | null) => (snapshot(r, t) as unknown as { state: T.TurncoatView }).state;
const NAMES = ["Ann", "Bo", "Cy", "Di"];

function room(names = NAMES, opts = {}) {
  const made = createRoom(setup(opts), names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  return { r: made.room, toks };
}
function running(opts = {}) {
  const x = room(NAMES, opts);
  expect(startRoom(x.r, x.toks.Ann!)).toEqual({ ok: true });
  return x;
}
/** Everyone picks, then the host skips the talking (the role card's clock is run out by hand). */
function toVote(r: Room, toks: Record<string, string>) {
  for (const [i, n] of NAMES.entries()) expect(act(r, toks[n]!, { type: "vote", side: i % 2 ? "a" : "b" })).toEqual({ ok: true });
  expect(state(r).phase).toBe("role");
  r.state = T.tick(state(r), state(r).phaseAt + T.ROLE_MS);
  while (state(r).phase !== "vote") expect(act(r, toks.Ann!, { type: "skipTalk" })).toEqual({ ok: true });
}
beforeEach(() => { _rooms.clear(); });

describe("Turncoat rooms", () => {
  it("cleans the setup and names the game", () => {
    const s = sanitizeSetup(setup({ tcRounds: 99, drinking: true, teams: 2, elimination: true }))!;
    expect(s.mission.title).toBe("Turncoat");
    expect(s.opts).toMatchObject({ tcRounds: 5, drinking: false, teams: 0 });
    expect(s.opts.elimination).toBeUndefined();
    expect(sanitizeSetup(setup())!.opts.tcRounds).toBe(3);
    expect(sanitizeSetup({ format: "turncoat", pool: "nba" })).toBeNull();
  });
  it("takes 4 to 10 players", () => {
    const three = room(["Ann", "Bo", "Cy"]);
    expect(startRoom(three.r, three.toks.Ann!)).toEqual({ error: "Need at least 4 players" });
    const ten = room(Array.from({ length: 10 }, (_, i) => `P${i}`));
    expect(joinRoom(ten.r.code, "Late")).toMatchObject({ error: expect.stringContaining("full") });
    expect(startRoom(ten.r, ten.toks.P0!)).toEqual({ ok: true });
  });
  it("tells only the turncoat, all the way to the reveal", () => {
    const { r, toks } = running();
    toVote(r, toks);
    const t = state(r).turncoat!;
    for (const n of [...NAMES, null]) {
      const v = view(r, n ? toks[n]! : null);
      expect(v.turncoat).toBe(n === t ? t : null);
      expect(Object.keys(v.picks)).toEqual(n ? [n] : []);
      expect(v.seed).toBe(0);
    }
    const snap = snapshot(r, toks[NAMES.find((n) => n !== t)!]!) as unknown as { setup: { seed: number } };
    expect(snap.setup.seed).toBe(0); // the seed would replay the draw
    for (const n of NAMES) act(r, toks[n]!, { type: "accuse", target: n === t ? NAMES.find((x) => x !== t)! : t });
    expect(view(r, null)).toMatchObject({ phase: "reveal", turncoat: t });
    expect(state(r).points[t]).toBe(0);
  });
  it("lets only the host skip and move on, and only the speaker finish", () => {
    const { r, toks } = running();
    for (const n of NAMES) act(r, toks[n]!, { type: "vote", side: "a" });
    r.state = T.tick(state(r), state(r).phaseAt + T.ROLE_MS);
    const [first, second] = state(r).order as [string, string];
    act(r, toks[second]!, { type: "spoke" });
    expect(T.speakerNow(state(r))).toBe(first);
    expect(act(r, toks[first]!, { type: "spoke" })).toEqual({ ok: true });
    expect(T.speakerNow(state(r))).toBe(second);
    expect(act(r, toks.Bo!, { type: "skipTalk" }).ok).toBe(false);
  });
  it("names the winner, and asks new questions next time", () => {
    const { r, toks } = running({ tcRounds: 2 });
    for (let i = 0; i < 2; i++) {
      toVote(r, toks);
      const t = state(r).turncoat!, other = NAMES.find((n) => n !== t)!;
      for (const n of NAMES) act(r, toks[n]!, { type: "accuse", target: n === other ? t : n === t ? other : other });
      expect(act(r, toks.Bo!, { type: "next" }).ok).toBe(false);
      expect(act(r, toks.Ann!, { type: "next" })).toEqual({ ok: true });
    }
    expect(r.status).toBe("done");
    expect(r.played.at(-1)).toMatchObject({ format: "turncoat" });
    const first = state(r).questions.map((q) => q.id);
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    expect(state(r).questions.filter((q) => first.includes(q.id))).toEqual([]);
  });
  it("calls the round off when the turncoat leaves", () => {
    const { r, toks } = running();
    toVote(r, toks);
    leaveRoom(r, toks[state(r).turncoat!]!);
    expect(state(r).history.at(-1)).toMatchObject({ calledOff: "left" });
  });
  it("can be a tournament game", () => {
    const made = createRoom(null, "Ann") as Made;
    expect(startTournament(made.room, made.seat.token, [{ format: "turncoat", pools: ["everyday"] }, "vote"])).toEqual({ ok: true });
  });
});
