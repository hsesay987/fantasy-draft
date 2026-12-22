import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./judge.service", () => ({ judge: vi.fn(() => new Promise(() => {})) }));

import { _rooms, act, createRoom, joinRoom, leaveRoom, sanitizeSetup, snapshot, startRoom, startTournament } from "./playRooms";
import type { DegreesState, DegreesView } from "../shared/topicDraft/formats/degrees";
import { addLink, shortestChain, startChain, type ChainGraph } from "../shared/topicDraft/chain/rules";
import { loadChain } from "../shared/topicDraft/chain/topics";

type Made = Extract<ReturnType<typeof createRoom>, { room: unknown }>;
type Room = Made["room"];
const setup = (opts: Record<string, unknown> = {}) => ({ format: "degrees", pool: "nba", opts });
const state = (r: Room) => r.state as DegreesState;
const view = (r: Room, t: string | null) => (snapshot(r, t) as unknown as { state: DegreesView }).state;

function running(names: string[], opts = {}) {
  const made = createRoom(setup(opts), names[0]!) as Made;
  const toks: Record<string, string> = { [names[0]!]: made.seat.token };
  for (const n of names.slice(1)) toks[n] = (joinRoom(made.room.code, n) as Made).seat.token;
  expect(startRoom(made.room, toks[names[0]!])).toEqual({ ok: true });
  return { r: made.room, toks };
}
let g: ChainGraph;
beforeAll(async () => { g = await loadChain("nba"); await loadChain("film"); }, 30_000);
beforeEach(() => { _rooms.clear(); });

describe("Six Degrees rooms", () => {
  it("cleans the setup and names the game", () => {
    const s = sanitizeSetup(setup({ degRounds: 99, degSeconds: 5, drinking: true, teams: 2, elimination: true }))!;
    expect(s.mission.title).toBe("Six Degrees of Basketball");
    expect(s.opts).toMatchObject({ degRounds: 8, degSeconds: 60, drinking: false, teams: 0 });
    expect(s.opts.elimination).toBeUndefined();
    expect(sanitizeSetup(setup())!.opts).toMatchObject({ degRounds: 5, degSeconds: 90 });
    expect(sanitizeSetup({ format: "degrees", pool: "films" })).toBeNull();
  });
  it("cleans the pair settings: a team and typed pairs need one sports topic", () => {
    const s = sanitizeSetup(setup({ degLevel: "brutal", degEra: 1999, degTeam: "Boston Celtics", degPairs: [["x", "y"], ["only one"], [1, 2]], degRounds: 3 }))!;
    expect(s.opts).toMatchObject({ degLevel: "normal", degEra: 0, degTeam: "Boston Celtics", degPairs: [["x", "y"]] });
    expect(sanitizeSetup(setup({ degLevel: "easy", degEra: 2010 }))!.opts).toMatchObject({ degLevel: "easy", degEra: 2010 });
    const mixed = sanitizeSetup({ format: "degrees", pool: "nba", pools: ["nba", "film"], opts: { degTeam: "Boston Celtics", degPairs: [["x", "y"]] } })!;
    expect(mixed.opts.degTeam).toBeUndefined();
    expect(mixed.opts.degPairs).toBeUndefined();
    expect(sanitizeSetup({ format: "degrees", pool: "film", opts: { degTeam: "Heat" } })!.opts.degTeam).toBeUndefined();
  });
  it("plays the host's pairs first, marked, then deals the rest to the settings", () => {
    const [a, b] = g.file.daily[0]!;
    const { r } = running(["Ann", "Bo"], { degRounds: 3, degTeam: "Boston Celtics", degPairs: [[a, b]] });
    const deals = state(r).deals;
    expect(deals[0]).toMatchObject({ a, b, host: true, best: shortestChain(g, a, b) });
    const celtics = g.file.teams.indexOf("Boston Celtics");
    for (const d of deals.slice(1)) {
      expect(d.host).toBeUndefined();
      for (const id of [d.a, d.b]) expect(g.groupsOf[g.at.get(id)!]!.some((i) => g.file.groups[i]![0] === celtics)).toBe(true);
    }
  });
  it("says why it can't start: a pair that won't link, or too few pairs for the settings", () => {
    const [a] = g.file.daily[0]!;
    const bad = createRoom(setup({ degPairs: [[a, a]] }), "Ann") as Made;
    joinRoom(bad.room.code, "Bo");
    expect(startRoom(bad.room, bad.seat.token)).toEqual({ error: "Pick two different people" });
    const tiny = g.file.teams.map((t, i) => [t, g.file.groups.filter((x) => x[0] === i).length] as const).sort((x, y) => x[1] - y[1])[0]![0];
    const few = createRoom(setup({ degTeam: tiny, degLevel: "easy", degEra: 2010, degRounds: 8 }), "Cy") as Made;
    joinRoom(few.room.code, "Di");
    expect(startRoom(few.room, few.seat.token)).toMatchObject({ error: expect.stringMatching(/^Only \d+ pairs? fits? those settings/) });
  });
  it("plays films, and takes turns between topics when the host picks both", () => {
    expect(sanitizeSetup(setup())!.mission.title).toBe("Six Degrees of Basketball");
    const made = createRoom({ format: "degrees", pool: "nba", pools: ["nba", "film"], opts: { degRounds: 3 } }, "Ann") as Made;
    joinRoom(made.room.code, "Bo");
    expect(made.room.setup!.mission.title).toMatch(/Basketball.*Film/);
    expect(startRoom(made.room, made.seat.token)).toEqual({ ok: true });
    expect(state(made.room).deals.map((d) => d.topic)).toEqual(["nba", "film", "nba"]);
    const one = createRoom({ format: "degrees", pool: "film", opts: { degRounds: 3 } }, "Cy") as Made;
    joinRoom(one.room.code, "Di");
    expect(startRoom(one.room, one.seat.token)).toEqual({ ok: true });
    expect(state(one.room).deals.map((d) => d.topic)).toEqual(["film", "film", "film"]);
  });
  it("never sends the answer or a later pair while a round is open", () => {
    const { r, toks } = running(["Ann", "Bo"], { degRounds: 3 });
    expect(state(r).deals).toHaveLength(3);
    const later = state(r).deals[1]!;
    for (const t of [toks.Ann!, null]) {
      const sent = JSON.stringify(snapshot(r, t));
      expect(sent).not.toContain(`"a":"${later.a}","b":"${later.b}"`);
      expect(view(r, t).deals[0]!.best).toEqual([]);
      expect(sent).not.toContain('"deals":[{"topic":"nba","a":"' + later.a);
    }
  });
  it("takes a real chain and refuses one the records do not back", () => {
    const { r, toks } = running(["Ann", "Bo"]);
    const { a, b, best } = state(r).deals[0]!;
    r.answerAt = undefined;
    const no = { ok: false, error: "That chain does not join up" };
    const stranger = g.file.people.find((p) => !best.includes(p[0]) && addLink(g, startChain([a, b]), p[0]).result === "miss")![0];
    expect(act(r, toks.Ann!, { type: "finish", chain: [a, stranger, b] })).toEqual(no);
    expect(act(r, toks.Ann!, { type: "finish" })).toEqual(no);
    expect(act(r, toks.Ann!, { type: "finish", chain: best })).toEqual({ ok: true });
    expect(view(r, toks.Bo!).finishes.Ann).toMatchObject({ links: best.length - 1, chain: [] });
    expect(act(r, toks.Bo!, { type: "lock" })).toEqual({ ok: true });
    expect(state(r)).toMatchObject({ phase: "reveal", points: { Ann: 3, Bo: 0 } });
  });
  it("lets only the host move on, names the winner, and deals new pairs next time", () => {
    const { r, toks } = running(["Ann", "Bo"], { degRounds: 3 });
    for (let i = 0; i < 3; i++) {
      r.answerAt = undefined;
      const d = state(r).deals[i]!;
      expect(act(r, toks.Bo!, { type: "finish", chain: shortestChain(g, d.a, d.b) })).toEqual({ ok: true });
      act(r, toks.Ann!, { type: "lock" });
      expect(act(r, toks.Bo!, { type: "next" }).ok).toBe(false);
      expect(act(r, toks.Ann!, { type: "next" })).toEqual({ ok: true });
    }
    expect(r.status).toBe("done");
    expect(r.played.at(-1)).toMatchObject({ format: "degrees", winner: "Bo" });
    const first = state(r).deals.map((d) => d.a + d.b);
    expect(JSON.stringify(snapshot(r, toks.Bo!).setup)).not.toContain("deals");
    expect(startRoom(r, toks.Ann!)).toEqual({ ok: true });
    expect(state(r).deals.filter((d) => first.includes(d.a + d.b))).toEqual([]);
  });
  it("does not wait for a player who leaves", () => {
    const { r, toks } = running(["Ann", "Bo", "Cy"]);
    act(r, toks.Ann!, { type: "lock" });
    act(r, toks.Bo!, { type: "lock" });
    expect(state(r).phase).toBe("play");
    leaveRoom(r, toks.Cy!);
    expect(state(r).phase).toBe("reveal");
  });
  it("can be a tournament game", () => {
    const made = createRoom(null, "Ann") as Made;
    expect(startTournament(made.room, made.seat.token, [{ format: "degrees", pools: ["nba"] }, "vote"])).toEqual({ ok: true });
  });
});
