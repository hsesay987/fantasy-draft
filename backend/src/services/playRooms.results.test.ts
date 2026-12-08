import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { act, createRoom, joinRoom, setResultSink, startRoom } from "./playRooms";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;

describe("room results for signed-in players", () => {
  afterEach(() => setResultSink(null));

  it("records a win for the winner and a loss for the others, for accounts only", () => {
    const sink = vi.fn();
    setResultSink(sink);
    const made = createRoom({ format: "vote", pool: "icks", opts: { teamSize: 3, ending: "vote" } }, "Ann", undefined, undefined, { userId: "u1", username: "Ann" }) as Made;
    const toks: Record<string, string> = { Ann: made.seat.token };
    toks.Bob = (joinRoom(made.room.code, "Bob", { userId: "u2", username: "Bob" }) as Made).seat.token;
    toks.Cy = (joinRoom(made.room.code, "Cy") as Made).seat.token; // a guest
    expect(startRoom(made.room, toks.Ann)).toEqual({ ok: true });
    const sides: Record<string, "a" | "b"> = { Ann: "a", Bob: "b", Cy: "b" };
    for (let round = 0; round < 3; round++) {
      for (const n of ["Ann", "Bob", "Cy"]) act(made.room, toks[n]!, { type: "vote", side: sides[n] });
      // Only Ann reads the room right.
      for (const n of ["Ann", "Bob", "Cy"]) for (const t of ["Ann", "Bob", "Cy"].filter((x) => x !== n))
        act(made.room, toks[n]!, { type: "guessVote", target: t, side: n === "Ann" ? sides[t] : sides[t] === "a" ? "b" : "a" });
      act(made.room, toks.Ann!, { type: "next" });
    }
    expect(made.room.status).toBe("done");
    expect(sink.mock.calls).toEqual([
      ["u1", { game: "vote", pool: "icks", result: "win", score: null }],
      ["u2", { game: "vote", pool: "icks", result: "loss", score: null }],
    ]);
  });

  it("records a game with no single winner as played", () => {
    const sink = vi.fn();
    setResultSink(sink);
    const made = createRoom({ format: "vote", pool: "icks", opts: { teamSize: 3, ending: "vote" } }, "Ann", undefined, undefined, { userId: "u1", username: "Ann" }) as Made;
    const toks: Record<string, string> = { Ann: made.seat.token, Bob: (joinRoom(made.room.code, "Bob") as Made).seat.token, Cy: (joinRoom(made.room.code, "Cy") as Made).seat.token };
    startRoom(made.room, toks.Ann);
    for (let round = 0; round < 3; round++) {
      for (const n of ["Ann", "Bob", "Cy"]) act(made.room, toks[n]!, { type: "vote", side: "a" });
      for (const n of ["Ann", "Bob", "Cy"]) for (const t of ["Ann", "Bob", "Cy"].filter((x) => x !== n)) act(made.room, toks[n]!, { type: "guessVote", target: t, side: "a" });
      act(made.room, toks.Ann!, { type: "next" });
    }
    expect(sink.mock.calls).toEqual([["u1", { game: "vote", pool: "icks", result: "done", score: null }]]);
  });
});
