import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, PUNCH_PRIVATE, publicRooms, sanitizeSetup, snapshot, startRoom } from "./playRooms";
import * as P from "../shared/topicDraft/formats/punchline";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];
const setup = (opts: Record<string, unknown> = {}) => ({ format: "punchline", pool: "classic", opts });
const state = (r: Room) => r.state as P.PunchState;
const view = (r: Room, t: string | null) => (snapshot(r, t) as unknown as { state: P.PunchView }).state;
const NAMES = ["Ann", "Bo", "Cy"];

function running(names = NAMES, opts = {}) {
  const made = createRoom(setup(opts), names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks.Ann!)).toEqual({ ok: true });
  return { r: made.room, toks };
}
const writeAll = (r: Room, toks: Record<string, string>) => { for (const n of NAMES) expect(act(r, toks[n]!, { type: "answer", text: `${n} joke` })).toEqual({ ok: true }); };
beforeEach(() => { _rooms.clear(); });

describe("Punch Line rooms", () => {
  it("cleans the setup and names the game", () => {
    const s = sanitizeSetup(setup({ plRounds: 99, drinking: true }))!;
    expect(s.mission.title).toBe("Punch Line");
    expect(s.opts).toMatchObject({ plRounds: 8, drinking: false });
    expect(sanitizeSetup(setup())!.opts.plRounds).toBe(5);
  });

  it("needs 3 players and stays out of public rooms", () => {
    const two = createRoom(setup(), "Ann") as Made;
    joinRoom(two.room.code, "Bo");
    expect(startRoom(two.room, two.seat.token)).toEqual({ error: "Need at least 3 players" });
    expect(createRoom(setup(), "Ann", undefined, undefined, {}, { isPublic: true })).toEqual({ error: PUNCH_PRIVATE });
    expect(publicRooms({ mature: false })).toEqual([]);
  });

  it("never shows who wrote what before the reveal", () => {
    const { r, toks } = running();
    writeAll(r, toks);
    expect(state(r).phase).toBe("vote");
    for (const n of [...NAMES, null]) {
      const v = view(r, n ? toks[n]! : null) as unknown as Record<string, unknown>;
      expect(v.answers).toBeUndefined();
      expect(v.order).toBeUndefined();
      expect(v.picks).toBeUndefined();
      expect((v.entries as P.Entry[]).map((e) => e.text).sort()).toEqual(NAMES.map((x) => `${x} joke`).sort());
      expect(v.mineAt).toBe(n ? state(r).order.indexOf(n) : null);
      expect(JSON.stringify(v)).not.toMatch(/"by"|"author"/);
    }
  });

  it("only the host strikes, and only in Punch Line", () => {
    const { r, toks } = running();
    writeAll(r, toks);
    expect(act(r, toks.Bo!, { type: "strike", cell: 0 })).toMatchObject({ ok: false, error: "Only the host can strike an answer" });
    expect(act(r, toks.Ann!, { type: "strike", cell: 0 })).toEqual({ ok: true });
    expect(view(r, toks.Bo!).entries[0]).toMatchObject({ struck: true });
  });

  it("scores the vote, never for your own answer", () => {
    const { r, toks } = running(NAMES, { plRounds: 3 });
    writeAll(r, toks);
    const at = (n: string) => state(r).order.indexOf(n);
    expect(act(r, toks.Ann!, { type: "choose", cell: at("Bo") })).toEqual({ ok: true });
    expect(act(r, toks.Cy!, { type: "choose", cell: at("Bo") })).toEqual({ ok: true });
    expect(act(r, toks.Bo!, { type: "choose", cell: at("Bo") })).toMatchObject({ ok: false }); // not your own
    expect(state(r).phase).toBe("vote");
    expect(act(r, toks.Bo!, { type: "choose", cell: at("Ann") })).toEqual({ ok: true });
    expect(state(r).phase).toBe("reveal");
    expect(state(r).points).toEqual({ Ann: 1, Bo: 4, Cy: 0 });
    expect(view(r, toks.Cy!).history[0]!.answers.Bo).toBe("Bo joke");
  });
});
