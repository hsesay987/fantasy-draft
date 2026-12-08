import { describe, expect, it, vi } from "vitest";

const { getJeopardy } = vi.hoisted(() => ({
  getJeopardy: vi.fn(async (_pool: string, _avoid: string[], _s?: unknown, _g?: unknown, _r?: unknown, count = 4) =>
    Array.from({ length: count }, (_, i) => ({ name: `Cat ${i}`, clues: [1, 2, 3, 4].map((n) => ({ q: `q${i}${n}`, right: "r", wrong: ["a", "b", "c"] })) })),
  ),
}));
const { bySlug } = vi.hoisted(() => ({ bySlug: vi.fn() }));
vi.mock("../lib/prisma", () => ({ default: { user: { findUnique: async () => null }, roomReport: { create: async () => ({}) } } }));
vi.mock("../services/customGames.store", () => ({ prismaCustomStore: { bySlug } }));
vi.mock("../services/trivia.service", () => ({ getFeud: vi.fn(), getJeopardy, isTriviaPool: (p: unknown) => p === "superheroes" || p === "villains" }));
// Mixing topics is a Pro setting: these rooms are made by a Pro host, and nothing is counted in a database.
vi.mock("../services/usage.store", () => ({ tierForUser: async () => "pro", prismaUsageStore: { bump: async () => 1, counts: async () => ({}) } }));

import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import router, { quizFor } from "./playRooms.route";
import { getFeud } from "../services/trivia.service";
import { act, createRoom, joinRoom, leaveRoom, needsQuiz, startRoom } from "../services/playRooms";

describe("quizFor party trivia", () => {
  it.each([10, 15, 20])("returns enough questions for %i", async (n) => {
    const quiz = await quizFor({ format: "partytrivia", pool: "superheroes", opts: { teamSize: n } });
    const questions = quiz!.categories!.reduce((sum, c) => sum + c.clues.length, 0);
    expect(questions).toBeGreaterThanOrEqual(n);
    expect(getJeopardy).toHaveBeenLastCalledWith("superheroes", [], undefined, undefined, undefined, Math.ceil(n / 4) + 1);
  });
  it("passes along what the room has seen, and ignores non-trivia topics", async () => {
    await quizFor({ format: "partytrivia", pool: "superheroes", opts: { teamSize: 10, avoid: ["cat:X"] } }, ["cat:Y"]);
    expect(getJeopardy.mock.lastCall![1]).toEqual(["cat:Y", "cat:X"]);
    expect(await quizFor({ format: "partytrivia", pool: "nope", opts: { teamSize: 10 } })).toBeUndefined();
  });
});

describe("quizFor Top Rung", () => {
  it("asks the bank for 8 categories, avoiding what the room has seen", async () => {
    getJeopardy.mockClear();
    const quiz = await quizFor({ format: "toprung", pool: "superheroes", opts: { avoid: ["cat:X"] } }, ["tr:Q"]);
    expect(getJeopardy).toHaveBeenLastCalledWith("superheroes", ["tr:Q", "cat:X"], undefined, undefined, undefined, 8);
    expect(quiz!.categories).toHaveLength(8);
    expect(await quizFor({ format: "toprung", pool: "nope", opts: {} })).toBeUndefined();
  });
  it("a Top Rung room without a fresh bank asks for one", () => {
    const made = createRoom({ format: "toprung", pool: "superheroes" }, "Ann") as any;
    expect(needsQuiz(made.room)).toBe(true);
  });
});

describe("quizFor mixed topics", () => {
  const ask = (pools: string[]) => quizFor({ format: "partytrivia", pool: pools[0], pools, seed: 5, opts: { teamSize: 15 } });
  const forPool = (p: string, n: number) => Array.from({ length: n }, (_, i) => ({ name: `${p} ${i}`, clues: [1, 2, 3, 4].map((k) => ({ q: `${p}${i}${k}`, right: "r", wrong: ["a", "b", "c"] })) }));
  it("splits the categories evenly (5 gives 3 and 2) and shuffles them", async () => {
    getJeopardy.mockClear();
    const per = (_p: string, _a: string[], _s?: unknown, _g?: unknown, _r?: unknown, count = 4) => forPool(_p, count);
    getJeopardy.mockImplementationOnce(async (...a: [string, string[]]) => per(...a, undefined, undefined, undefined, 3)).mockImplementationOnce(async (...a: [string, string[]]) => per(...a, undefined, undefined, undefined, 2));
    const quiz = await ask(["superheroes", "villains"]);
    expect(getJeopardy.mock.calls.map((c) => [c[0], c[5]])).toEqual([["superheroes", 3], ["villains", 2]]);
    const names = quiz!.categories!.map((c) => c.name);
    expect(names).toHaveLength(5);
    expect(new Set(names).size).toBe(5);
  });
  it("shuffles by the given seed: a permutation, and other seeds can order it differently", async () => {
    const orders = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      getJeopardy.mockClear();
      getJeopardy.mockImplementationOnce(async () => forPool("S", 3)).mockImplementationOnce(async () => forPool("V", 2));
      const quiz = await quizFor({ format: "partytrivia", pool: "superheroes", pools: ["superheroes", "villains"], opts: { teamSize: 15 } }, [], seed);
      const names = quiz!.categories!.map((c) => c.name);
      expect([...names].sort()).toEqual(["S 0", "S 1", "S 2", "V 0", "V 1"]);
      orders.add(names.join());
    }
    expect(orders.size).toBeGreaterThan(1);
  });
  it.each([
    ["pools only", { pools: ["superheroes", "villains"] }],
    ["pool that differs from pools[0]", { pool: "villains", pools: ["superheroes", "villains"] }],
  ])("a room created with %s gets a mixed server quiz", async (_n, pick) => {
    const app = express();
    app.use(express.json());
    app.use("/play-rooms", router);
    const server = await new Promise<Server>((res) => { const s = app.listen(0, () => res(s)); });
    try {
      getJeopardy.mockClear();
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/play-rooms`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Ann", setup: { format: "partytrivia", opts: { teamSize: 15 }, ...pick } }) });
      expect(res.status).toBe(200);
      expect(getJeopardy.mock.calls.map((c) => c[0]).slice(0, 2).sort()).toEqual(["superheroes", "villains"]);
    } finally {
      server.close();
    }
  });
  it("fills from the other topic when one fails", async () => {
    getJeopardy.mockClear();
    getJeopardy.mockImplementationOnce(async (_p: string, _a: string[], _s?: unknown, _g?: unknown, _r?: unknown, count = 4) => forPool("S", count)).mockImplementationOnce(async () => { throw new Error("down"); });
    getJeopardy.mockImplementationOnce(async (_p: string, _a: string[], _s?: unknown, _g?: unknown, _r?: unknown, count = 4) => forPool("S2", count));
    const quiz = await ask(["superheroes", "villains"]);
    expect(quiz!.categories).toHaveLength(5);
    expect(getJeopardy.mock.calls[2]![0]).toBe("superheroes");
  });
  it("returns undefined when every topic fails", async () => {
    getJeopardy.mockImplementationOnce(async () => { throw new Error("down"); }).mockImplementationOnce(async () => { throw new Error("down"); });
    expect(await ask(["superheroes", "villains"])).toBeUndefined();
  });
});

describe("POST /:code/start after a game", () => {
  it("leaves a refused Play again with no new bank on the room", async () => {
    const cats = await getJeopardy("superheroes", [], undefined, undefined, undefined, 4);
    const made = createRoom({ format: "partytrivia", pool: "superheroes", opts: { teamSize: 10 } }, "Ann", { categories: cats }) as any;
    const r = made.room, ann = made.seat.token;
    const bob = (joinRoom(r.code, "Bob") as any).seat.token;
    expect(startRoom(r, ann)).toEqual({ ok: true });
    leaveRoom(r, bob);
    for (let guard = 0; r.status === "playing" && guard < 100; guard++) {
      if (r.state.phase === "question") act(r, ann, { type: "answer", choice: r.state.questions[r.state.round].options[0] });
      else act(r, ann, { type: "next" });
    }
    expect(r.status).toBe("done");
    const bank = r.setup.quiz;

    const app = express();
    app.use(express.json());
    app.use("/play-rooms", router);
    const server = await new Promise<Server>((res) => { const s = app.listen(0, () => res(s)); });
    try {
      getJeopardy.mockClear();
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/play-rooms/${r.code}/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: ann }) });
      expect(res.status).toBe(400);
      expect(r.setup.quiz).toBe(bank);
      expect(needsQuiz(r)).toBe(true);
    } finally {
      server.close();
    }
  });
});

describe("seen questions on non-party setups", () => {
  it("reach the trivia bank on create (jeopardy) and on /game (feud), though they are not stored", async () => {
    const app = express();
    app.use(express.json());
    app.use("/play-rooms", router);
    const server = await new Promise<Server>((res) => { const s = app.listen(0, () => res(s)); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/play-rooms`;
    const post = async (path: string, body: unknown) => (await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json() as Promise<any>;
    try {
      getJeopardy.mockClear();
      const made = await post("", { name: "Ann", setup: { format: "jeopardy", pool: "superheroes", mission: { weights: { power: 1 } }, opts: { avoid: ["Some question", 5, "x<y>"] } } });
      expect(made).toHaveProperty("code");
      expect(getJeopardy.mock.lastCall![1]).toEqual(["Some question", "5", "x y"]);
      vi.mocked(getFeud).mockClear();
      await post(`/${made.code}/game`, { token: made.token, setup: { format: "feud", pool: "superheroes", mission: { weights: { power: 1 } }, opts: { avoid: ["Seen survey"] } } });
      expect(vi.mocked(getFeud).mock.lastCall![2]).toEqual(["Seen survey"]);
    } finally {
      server.close();
    }
  });
});

describe("quizFor a community Summit board", () => {
  const board = Array.from({ length: 4 }, (_, c) => ({ name: `Board ${c}`, clues: [1, 2, 3, 4].map((n) => ({ q: `bq${c}${n}`, right: "r", wrong: ["a", "b", "c"] })) }));
  const row = (over = {}) => ({ id: "g1", slug: "abcd2345", authorId: "u1", authorName: "Ann", kind: "summit", title: "Office board", description: "", content: { categories: board }, status: "published", visibility: "public", plays: 0, likes: 0, dislikes: 0, reports: 0, updatedAt: new Date(), publishedAt: new Date(), ...over });

  it("deals the board for Party Trivia and Top Rung, every game (so a rematch has questions too)", async () => {
    getJeopardy.mockClear();
    bySlug.mockResolvedValue(row());
    for (const format of ["partytrivia", "toprung"]) {
      const quiz = await quizFor({ format, pool: "custom:abcd2345", opts: { teamSize: 10 } });
      expect(quiz!.categories!.map((c) => c.name).sort()).toEqual(board.map((c) => c.name));
    }
    expect(getJeopardy).not.toHaveBeenCalled();
  });
  it("has nothing for an unpublished board", async () => {
    bySlug.mockResolvedValue(row({ status: "draft" }));
    expect(await quizFor({ format: "toprung", pool: "custom:abcd2345", opts: {} })).toBeUndefined();
  });
});
