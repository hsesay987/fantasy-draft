import { beforeEach, describe, expect, it } from "vitest";
import { _rooms, createRoom, joinRoom, kickSeat, leaveRoom, publicRooms, setListing, shouldAutoStart, snapshot } from "./playRooms";
import { DEFAULT_OPTS } from "../shared/play/types";

const setup = (format = "vote") => ({
  format, pool: "icks",
  mission: { id: "m", title: "Would you rather", blurb: "", weights: {} },
  opts: { ...DEFAULT_OPTS, teamSize: 3, timerSeconds: null, rankSize: 5 },
  roles: [], loadout: null,
});

function hosted(format: string | null = "vote") {
  const c = createRoom(format ? setup(format) : null, "Host", undefined, undefined, { userId: "u-host", username: "HostName", addr: "ip-host" }) as any;
  return { room: c.room, host: c.seat.token as string };
}
const list = (room: any, host: string, patch: object = {}) => setListing(room, host, { public: true, title: "Fun night", size: 4, ...patch });

beforeEach(() => _rooms.clear());

describe("public rooms", () => {
  it("seats a signed-in player under their username, and a guest with a Guest mark", () => {
    const { room, host } = hosted();
    expect(room.seats[0].name).toBe("HostName");
    const g = joinRoom(room.code, "Pat", { addr: "ip-1" }) as any;
    const a = joinRoom(room.code, "typed", { userId: "u-2", username: "RealName", addr: "ip-2" }) as any;
    expect(a.seat.name).toBe("RealName");
    const s = snapshot(room, host);
    expect(s.seats.map((x: any) => [x.name, x.guest])).toEqual([["HostName", false], ["Pat", true], ["RealName", false]]);
    expect(g.seat.userId).toBeUndefined();
  });

  it("lets only the host list a room, and only once a game is picked", () => {
    const empty = hosted(null);
    expect(list(empty.room, empty.host)).toMatchObject({ error: expect.stringContaining("Pick a game") });
    const { room, host } = hosted();
    const guest = (joinRoom(room.code, "Pat", { addr: "ip-1" }) as any).seat.token;
    expect(list(room, guest)).toMatchObject({ error: expect.any(String) });
    expect(list(room, host)).toEqual({ ok: true });
    expect(snapshot(room, host).listing).toMatchObject({ public: true, title: "Fun night", size: 4, locked: false, autoStart: false });
  });

  it("keeps the size between the players already in and the game's limit", () => {
    const { room, host } = hosted();
    joinRoom(room.code, "A", { addr: "1" }); joinRoom(room.code, "B", { addr: "2" });
    expect(list(room, host, { size: 2 })).toMatchObject({ error: expect.stringContaining("3") });
    expect(list(room, host, { size: 13 })).toMatchObject({ error: expect.stringContaining("12") });
    expect(list(room, host, { size: 3 })).toEqual({ ok: true });
    expect(joinRoom(room.code, "C", { addr: "3" })).toMatchObject({ error: expect.stringContaining("full") });
  });

  it("refuses joins to a locked room, and to anyone the host kicked", () => {
    const { room, host } = hosted();
    list(room, host);
    joinRoom(room.code, "Pat", { addr: "ip-pat" });
    joinRoom(room.code, "x", { userId: "u-kim", username: "Kim", addr: "ip-kim" });
    expect(kickSeat(room, host, "HostName")).toMatchObject({ error: expect.any(String) });
    expect(kickSeat(room, host, "Pat")).toEqual({ ok: true });
    expect(kickSeat(room, host, "Kim")).toEqual({ ok: true });
    expect(room.seats.map((s: any) => s.name)).toEqual(["HostName"]);
    expect(joinRoom(room.code, "Pat2", { addr: "ip-pat" })).toMatchObject({ error: expect.stringContaining("removed") });
    expect(joinRoom(room.code, "y", { userId: "u-kim", username: "Kim", addr: "ip-new" })).toMatchObject({ error: expect.stringContaining("removed") });
    list(room, host, { locked: true });
    expect(joinRoom(room.code, "Sam", { addr: "ip-sam" })).toMatchObject({ error: expect.stringContaining("locked") });
  });

  it("lists public rooms that are waiting, with 18+ decks only when asked", () => {
    const a = hosted(); list(a.room, a.host, { title: "Open" });
    const b = hosted(); list(b.room, b.host, { title: "Hidden", public: false });
    const c = hosted(); list(c.room, c.host, { title: "Grown-ups" });
    c.room.setup.custom = { slug: "x", title: "Spicy", mature: true };
    const titles = (m: boolean) => publicRooms({ mature: m }).map((r) => r.title).sort();
    expect(titles(false)).toEqual(["Open"]);
    expect(titles(true)).toEqual(["Grown-ups", "Open"]);
    expect(publicRooms({ mature: false })[0]).toMatchObject({ code: a.room.code, players: 1, size: 4, host: "HostName", status: "lobby", joinable: true, game: expect.any(String) });
  });

  it("starts by itself when a room set to auto-start fills", () => {
    const { room, host } = hosted();
    list(room, host, { size: 2, autoStart: true });
    expect(shouldAutoStart(room)).toBe(false);
    joinRoom(room.code, "Pat", { addr: "1" });
    expect(shouldAutoStart(room)).toBe(true);
  });

  it("drops a room from the list when its host leaves and nobody is left", () => {
    const { room, host } = hosted(); list(room, host);
    leaveRoom(room, host);
    expect(publicRooms({ mature: true })).toEqual([]);
  });
});

describe("reels", () => {
  it("lets a private room film, and never a room opened to strangers or made by matchmaking", () => {
    const { room, host } = hosted();
    expect(snapshot(room, host).filmable).toBe(true);
    list(room, host, { public: false });
    expect(snapshot(room, host).filmable).toBe(false);
    const other = hosted();
    other.room.matched = true;
    expect(snapshot(other.room, other.host).filmable).toBe(false);
  });
});
