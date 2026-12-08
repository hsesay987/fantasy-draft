import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _rooms, act, createRoom, endGame, handHost, joinRoom, kickSeat, setScreen, snapshot, startRoom } from "./playRooms";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
const vote = { format: "vote", pool: "icks", opts: { teamSize: 5 } };
const T0 = 1_800_000_000_000;

function running() {
  const made = createRoom(vote, "Ann") as Made;
  const toks: Record<string, string> = { Ann: made.seat.token };
  for (const n of ["Bob", "Cy"]) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks.Ann)).toEqual({ ok: true });
  return { r: made.room, toks };
}
const hostOf = (r: Made["room"], tok: string) => (snapshot(r, tok) as { seats: { name: string; host: boolean }[] }).seats.find((s) => s.host)?.name;

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); });
afterEach(() => { vi.useRealTimers(); _rooms.clear(); });

describe("host tools while paused", () => {
  it("hands the host to another player, who can then pause", () => {
    const { r, toks } = running();
    expect(handHost(r, toks.Bob!, "Cy")).toEqual({ error: "Only the host can do that" });
    expect(handHost(r, toks.Ann!, "Ann")).toEqual({ error: "You're already the host" });
    expect(handHost(r, toks.Ann!, "Zed")).toEqual({ error: "That player isn't in the room" });
    expect(handHost(r, toks.Ann!, "Bob")).toEqual({ ok: true });
    expect(hostOf(r, toks.Ann!)).toBe("Bob");
    expect(act(r, toks.Ann!, { type: "pause" })).toMatchObject({ ok: false });
    expect(act(r, toks.Bob!, { type: "pause" })).toEqual({ ok: true });
    // The game itself is untouched: same players, same order.
    expect(r.setup!.players).toEqual(["Ann", "Bob", "Cy"]);
  });

  it("won't hand over a room a screen is hosting", () => {
    const made = createRoom(vote, "Ann") as Made;
    joinRoom(made.room.code, "Bob");
    expect(setScreen(made.room, made.seat.token, true)).toMatchObject({ ok: true });
    expect(handHost(made.room, made.seat.token, "Bob")).toEqual({ error: "A screen hosts this room. Turn the screen off first." });
  });

  it("removes a player mid-game, and the game goes on without them", () => {
    const { r, toks } = running();
    act(r, toks.Ann!, { type: "pause" });
    expect(kickSeat(r, toks.Ann!, "Cy")).toEqual({ ok: true });
    expect(r.status).toBe("playing");
    expect(r.seats.find((s) => s.name === "Cy")?.left).toBe(true);
  });

  it("ends the game early and brings everyone back to the room", () => {
    const { r, toks } = running();
    act(r, toks.Ann!, { type: "pause" });
    expect(endGame(r, toks.Bob!)).toEqual({ error: "Only the host can do that" });
    expect(endGame(r, toks.Ann!)).toEqual({ ok: true });
    expect(r.status).toBe("lobby");
    expect(r.state).toBeNull();
    expect(r.pausedAt).toBeUndefined();
    expect(endGame(r, toks.Ann!)).toEqual({ error: "No game is running" });
  });
});
