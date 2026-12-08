import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, leaveRoom, sanitizeSetup, snapshot, startRoom } from "./playRooms";
import type { ImposterState } from "../shared/topicDraft/formats/imposter";
import { ASK_POOL } from "../shared/topicDraft/imposter/asks";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];

const asks = (opts: Record<string, unknown> = {}) => ({ format: "imposter", pool: "superheroes", pools: ["superheroes"], opts: { teamSize: 1, imposterMode: "question", ...opts } });

function running(names: string[], setup: unknown = asks()) {
  const made = createRoom(setup, names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks[names[0]!])).toEqual({ ok: true });
  return { r: made.room, toks };
}
const state = (r: Room) => r.state as ImposterState;
const view = (r: Room, tok: string | null) => (snapshot(r, tok) as unknown as { state: ImposterState }).state;

beforeEach(() => _rooms.clear());
afterEach(() => vi.restoreAllMocks());

describe("Imposter question mode in a room", () => {
  it("plays from the question bank, always ends on the vote, and keeps the talk setting", () => {
    const s = sanitizeSetup(asks({ ending: "guess" }))!;
    expect(s.pool).toBe(ASK_POOL);
    expect(s.pools).toEqual([ASK_POOL]);
    expect(s.mission.title).toBe("Imposter: Questions");
    expect(s.opts).toMatchObject({ imposterMode: "question", imposterTalk: true, ending: "vote" });
    expect(sanitizeSetup(asks({ imposterTalk: false }))!.opts.imposterTalk).toBe(false);
    const word = sanitizeSetup({ format: "imposter", pool: "superheroes", opts: { teamSize: 1, imposterMode: "nope" } })!;
    expect(word.opts.imposterMode).toBeUndefined();
    expect(word.pool).toBe("superheroes");
  });

  it("answers, talks, and votes through the room, hiding the right things from each phone", () => {
    const names = ["Ann", "Bob", "Cy"];
    const { r, toks } = running(names);
    const s = state(r);
    expect(s.phase).toBe("answer");
    const imp = s.imposter;
    const crewMate = names.find((n) => n !== imp)!;
    expect(view(r, toks[imp]!).asks![0]!.crew).toBe(s.asks![0]!.odd);
    expect(view(r, toks[crewMate]!).asks![0]!.crew).toBe(s.asks![0]!.crew);
    const text = s.asks![0]!.kind === "number" ? "5" : "Pizza";
    for (const n of names) expect(act(r, toks[n]!, { type: "answer", text })).toEqual({ ok: true });
    expect(state(r).phase).toBe("talk");
    expect(view(r, toks[imp]!).imposter).toBe(imp);
    // Anyone seated can say they're done; only the host can cut the talk short.
    expect(act(r, toks.Bob!, { type: "next" })).toEqual({ ok: true });
    expect(act(r, toks.Bob!, { type: "skipTalk" })).toMatchObject({ ok: false });
    expect(act(r, toks.Ann!, { type: "skipTalk" })).toEqual({ ok: true });
    expect(state(r).phase).toBe("vote");
    for (const n of names) act(r, toks[n]!, { type: "accuse", target: n === imp ? crewMate : imp });
    expect(state(r).done).toBe(true);
    expect(state(r).winner).toBe("crew");
  });

  it("doesn't wait on a player who left", () => {
    const names = ["Ann", "Bob", "Cy"];
    const { r, toks } = running(names);
    const text = state(r).asks![0]!.kind === "number" ? "5" : "Pizza";
    act(r, toks.Ann!, { type: "answer", text });
    act(r, toks.Bob!, { type: "answer", text });
    leaveRoom(r, toks.Cy!);
    expect(state(r).phase).toBe("talk");
  });
});
