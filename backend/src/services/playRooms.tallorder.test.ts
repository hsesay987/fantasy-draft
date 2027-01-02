import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, leaveRoom, publicRooms, sanitizeSetup, setListing, snapshot, startRoom, TALL_PRIVATE } from "./playRooms";
import * as T from "../shared/topicDraft/formats/tallorder";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];
const setup = (opts: Record<string, unknown> = {}) => ({ format: "tallorder", pool: T.TALL_POOL, opts });
const state = (r: Room) => r.state as T.TallState;
const view = (r: Room, t: string | null) => (snapshot(r, t) as unknown as { state: T.TallView }).state;
const FOUR = ["Ann", "Bo", "Cy", "Di"];

function running(names = FOUR, opts = {}) {
  const made = createRoom(setup(opts), names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks.Ann!)).toEqual({ ok: true });
  return { r: made.room, toks };
}
const build = (r: Room, tok: string, cells: number[]) => { expect(act(r, tok, { type: "hide", cells })).toEqual({ ok: true }); expect(act(r, tok, { type: "lock" })).toEqual({ ok: true }); };
const answer = (r: Room) => state(r).cards[state(r).round]!.answers[0]!;
beforeEach(() => { _rooms.clear(); });

describe("Tall Order rooms", () => {
  it("cleans the setup: pairs for up to six teams, no drinking, no point teams", () => {
    const s = sanitizeSetup(setup({ teams: 3, drinking: true, teamMap: { Ann: 5, Bo: 6, Cy: 0 } }))!;
    expect(s.mission.title).toBe("Tall Order");
    expect(s.opts).toMatchObject({ teams: 0, drinking: false, teamMap: { Ann: 5, Cy: 0 } });
    expect(s.opts.teamMap.Bo).toBeUndefined();
  });

  it("starts with two players, and stays out of public rooms", () => {
    expect(state(running(["Ann", "Bo"]).r).duo).toBe(true);
    expect(createRoom(setup(), "Ann", undefined, undefined, {}, { isPublic: true })).toEqual({ error: TALL_PRIVATE });
    const mine = createRoom(setup(), "Ann") as Made;
    expect(setListing(mine.room, mine.seat.token, { public: true })).toEqual({ error: TALL_PRIVATE });
    expect(publicRooms({ mature: false })).toEqual([]);
  });

  it("plays the host's pairs through a round", () => {
    const { r, toks } = running(FOUR, { teamMap: { Ann: 0, Di: 0, Bo: 1, Cy: 1 } });
    expect(state(r).teams).toEqual([["Ann", "Di"], ["Bo", "Cy"]]);
    expect(act(r, toks.Di!, { type: "hide", cells: [1] })).toMatchObject({ ok: false });
    build(r, toks.Ann!, [0, 1, 2]);
    build(r, toks.Bo!, [4, 5]);
    expect(act(r, toks.Ann!, { type: "guess", text: answer(r) })).toMatchObject({ ok: false });
    expect(act(r, toks.Di!, { type: "guess", text: "x".repeat(200) })).toMatchObject({ ok: false, error: "That answer is too long" });
    expect(act(r, toks.Di!, { type: "guess", text: answer(r) })).toEqual({ ok: true });
    expect(act(r, toks.Cy!, { type: "guess", text: "no idea" })).toEqual({ ok: true });
    expect(state(r)).toMatchObject({ phase: "reveal", teamPoints: [13, 8] });
    expect(act(r, toks.Bo!, { type: "next" })).toMatchObject({ ok: false, error: "Only the host can move on" });
    expect(act(r, toks.Ann!, { type: "next" })).toEqual({ ok: true });
    expect(state(r).round).toBe(1);
  });

  it("sends a Guesser and a watcher nothing they could look up", () => {
    const { r, toks } = running();
    const words = state(r).cards[0]!.q.replace("?", "").split(" ");
    const hidden = (text: string, cells: number[]) => cells.map((i) => words[i]!).filter((w) => w.length > 4 && text.includes(w));
    const all = words.map((_, i) => i);
    for (const t of [toks.Bo!, toks.Di!, null]) {
      const text = JSON.stringify(snapshot(r, t));
      expect(text).not.toContain(answer(r));
      expect(hidden(text, all)).toEqual([]);
    }
    build(r, toks.Ann!, [1, 2, 3]);
    build(r, toks.Cy!, [5]);
    const text = JSON.stringify(snapshot(r, toks.Bo!));
    expect(text).not.toContain(answer(r));
    expect(text).not.toContain(state(r).cards[0]!.q);
    expect(hidden(text, [1, 2, 3]).filter((w) => ![0, 4, 5, 6, 7, 8, 9].some((i) => words[i]!.includes(w)))).toEqual([]);
    expect(view(r, toks.Bo!).shown!.filter((w) => w === null)).toHaveLength(3);
    expect(view(r, toks.Ann!).answer).toBe(answer(r));
  });

  it("doesn't wait for a player who left", () => {
    const { r, toks } = running(["Ann", "Bo", "Cy", "Di", "Ed", "Flo"]);
    build(r, toks.Ann!, [1]);
    build(r, toks.Ed!, [1]);
    leaveRoom(r, toks.Cy!);
    expect(state(r).phase).toBe("guess");
    act(r, toks.Bo!, { type: "guess", text: answer(r) });
    act(r, toks.Flo!, { type: "guess", text: answer(r) });
    expect(state(r)).toMatchObject({ phase: "reveal", teamPoints: [11, 10, 11] });
  });

  it("deals a rematch new questions", () => {
    const { r, toks } = running(["Ann", "Bo"]);
    const first = state(r).cards[0]!.id;
    build(r, toks.Ann!, [1]);
    r.state = { ...state(r), teamPoints: [29] };
    act(r, toks.Bo!, { type: "guess", text: answer(r) });
    act(r, toks.Ann!, { type: "next" });
    expect(state(r)).toMatchObject({ done: true, won: [0] });
    expect(r.seen).toContain(first);
  });
});
