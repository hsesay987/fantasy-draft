import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, BLUFF_PRIVATE, createRoom, joinRoom, publicRooms, sanitizeSetup, snapshot, startRoom } from "./playRooms";
import * as SB from "../shared/topicDraft/formats/bluff";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];
const setup = (opts: Record<string, unknown> = {}) => ({ format: "bluff", pool: "classic", opts });
const state = (r: Room) => r.state as SB.BluffState;
const view = (r: Room, t: string | null) => (snapshot(r, t) as unknown as { state: SB.BluffView }).state;
const NAMES = ["Ann", "Bo", "Cy"];

function running(names = NAMES, opts = {}) {
  const made = createRoom(setup(opts), names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks.Ann!)).toEqual({ ok: true });
  return { r: made.room, toks };
}
/** A lie that fits the card: far-off numbers on number cards, made-up words otherwise. */
const lieFor = (r: Room, n: string) => (state(r).cards[state(r).round]!.num ? String(1_000_000_000 + NAMES.indexOf(n) * 1000) : `${n} fib`);
const lieAll = (r: Room, toks: Record<string, string>) => { for (const n of NAMES) expect(act(r, toks[n]!, { type: "answer", text: lieFor(r, n) })).toEqual({ ok: true }); };
beforeEach(() => { _rooms.clear(); });

describe("Stat Bluff rooms", () => {
  it("cleans the setup and names the game", () => {
    const s = sanitizeSetup(setup({ sbRounds: 99, drinking: true, sbSports: "yes" }))!;
    expect(s.mission.title).toBe("Stat Bluff");
    expect(s.opts).toMatchObject({ sbRounds: 8, drinking: false, sbSports: false });
    expect(sanitizeSetup(setup())!.opts.sbRounds).toBe(5);
  });

  it("needs 3 players and stays out of public rooms", () => {
    const two = createRoom(setup(), "Ann") as Made;
    joinRoom(two.room.code, "Bo");
    expect(startRoom(two.room, two.seat.token)).toEqual({ error: "Need at least 3 players" });
    expect(createRoom(setup(), "Ann", undefined, undefined, {}, { isPublic: true })).toEqual({ error: BLUFF_PRIVATE });
    expect(publicRooms({ mature: false })).toEqual([]);
  });

  it("refuses the truth with a reason the phone can show", () => {
    const { r, toks } = running();
    const c = state(r).cards[0]!;
    expect(act(r, toks.Ann!, { type: "answer", text: c.answer })).toEqual({ ok: false, error: "That's the truth. Write a lie." });
    expect(state(r).lies).toEqual({});
  });

  it("never shows the answer, who wrote what, or picks before the reveal", () => {
    const { r, toks } = running();
    const truth = state(r).cards[0]!.answer;
    for (const n of [...NAMES, null]) expect(view(r, n ? toks[n]! : null).cards[0]!.answer).toBe("");
    lieAll(r, toks);
    expect(state(r).phase).toBe("pick");
    for (const n of [...NAMES, null]) {
      const v = view(r, n ? toks[n]! : null) as unknown as Record<string, unknown>;
      expect(v.lies).toBeUndefined();
      expect(v.order).toBeUndefined();
      expect(v.picks).toBeUndefined();
      expect((v.cards as SB.BluffView["cards"])[0]!.answer).toBe("");
      expect((v.entries as SB.Entry[])).toHaveLength(4);
      expect(v.mineAt).toBe(n ? state(r).order.indexOf(n) : null);
    }
    expect(truth).not.toBe("");
  });

  it("scores the pick, and only the host strikes or moves on", () => {
    const { r, toks } = running(NAMES, { sbRounds: 3 });
    lieAll(r, toks);
    const at = (n: string) => state(r).order.indexOf(n);
    expect(act(r, toks.Bo!, { type: "strike", cell: at("Cy") })).toMatchObject({ ok: false, error: "Only the host can strike an answer" });
    expect(act(r, toks.Ann!, { type: "choose", cell: state(r).order.indexOf(SB.TRUTH) })).toEqual({ ok: true });
    expect(act(r, toks.Bo!, { type: "choose", cell: at("Bo") })).toMatchObject({ ok: false }); // not your own
    expect(act(r, toks.Bo!, { type: "choose", cell: at("Cy") })).toEqual({ ok: true });
    expect(act(r, toks.Cy!, { type: "choose", cell: at("Ann") })).toEqual({ ok: true });
    expect(state(r).phase).toBe("reveal");
    expect(state(r).points).toEqual({ Ann: 3, Bo: 0, Cy: 1 });
    expect(act(r, toks.Bo!, { type: "choose", cell: at("Ann") })).toEqual({ ok: true }); // a laugh
    expect(act(r, toks.Bo!, { type: "next" })).toMatchObject({ ok: false, error: "Only the host can move on" });
    expect(act(r, toks.Ann!, { type: "next" })).toEqual({ ok: true });
    expect(state(r).points.Ann).toBe(4);
    expect(state(r).round).toBe(1);
  });
});
