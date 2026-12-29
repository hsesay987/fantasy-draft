import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

// The route's stores and the judge are faked: no database and no model.
const saved: { puzzle: unknown; results: { score: number }[] } = { puzzle: null, results: [] };
vi.mock("../services/daily.service", async (orig) => {
  const real = await orig<typeof import("../services/daily.service")>();
  return {
    ...real,
    prismaDailyStore: {
      async puzzle() { return saved.puzzle; },
      async savePuzzle(_g: string, _d: string, content: unknown) { saved.puzzle = content; return content; },
      async addResult(r: { score: number }) { saved.results.push(r); return true; },
      async scores() { return saved.results.map((r) => r.score); },
      async resultOf() { return saved.results[0]?.score ?? null; },
    },
  };
});
vi.mock("../services/npatJudge.instance", () => ({ cachedVerdict: async () => null }));
vi.mock("../services/trivia.service", () => ({ getFeud: vi.fn(), getJeopardy: vi.fn(), isTriviaPool: () => false }));
vi.mock("../services/costimation.service", () => ({ pickProducts: vi.fn(), cachedPrismaCostStore: {} }));

import router from "./daily.route";
import { dayKey, npatPuzzle, npatRescore } from "../services/daily.service";
import { entriesOf } from "../shared/topicDraft/npat/source";
import { startsWith } from "../shared/topicDraft/npat/rules";
import { chainDay, CHAIN_START, dailyPair, scoreChain, shortestChain } from "../shared/topicDraft/chain/rules";
import { swapDay } from "../shared/topicDraft/swap/day";
import { bestLadder, dailySwap } from "../shared/topicDraft/swap/rules";
import { loadChain } from "../shared/topicDraft/chain/topics";

let server: Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/daily", router);
  await new Promise<void>((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/daily`;
});
afterAll(() => { server.close(); });
beforeEach(() => { saved.puzzle = null; saved.results = []; });

describe("daily npat route", () => {
  it("stores the server's re-score, not a forged high score", async () => {
    const puzzle = npatPuzzle(dayKey());
    saved.puzzle = puzzle;
    // One real list answer; the other four categories are left blank, so the true score is well under 1.
    const cat = puzzle.categories[0]!;
    const e = entriesOf(cat).find((x) => startsWith(puzzle.letter, x.name))!;
    const answers = [{ category: cat, text: e.name }];
    const truth = (await npatRescore(puzzle, answers, async () => null)).score;
    expect(truth).toBeLessThan(1);
    const res = await fetch(`${base}/npat/result`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ player: "player-abcdef12", score: 1, answers }),
    });
    expect(res.status).toBe(200);
    expect(saved.results).toHaveLength(1);
    expect(saved.results[0]!.score).toBe(truth);
  });

  it("rebuilds a saved four-category puzzle to five categories", async () => {
    const good = npatPuzzle(dayKey());
    saved.puzzle = { letter: good.letter, categories: good.categories.slice(0, 4) };
    const res = await fetch(`${base}/npat`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { content: { letter: string; categories: string[] } };
    expect(body.content.categories).toHaveLength(5);
    expect(body.content.categories).toEqual(good.categories);
  });
});

describe("daily Six Degrees results", () => {
  const send = (game: string, body: object) => fetch(`${base}/${game}/result`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ player: "player-abcdef12", ...body }) });
  const pairOn = async (day: string) => { const g = await loadChain("nba"); const pair = dailyPair(g.file, chainDay(Date.parse(`${day}T00:00:00Z`))); return { g, pair, best: shortestChain(g, ...pair)! }; };

  it("scores the chain itself, whatever the browser claims", async () => {
    const { g, pair, best } = await pairOn(dayKey());
    expect((await send("chain:nba", { score: 0, detail: { chain: best, misses: 0 } })).status).toBe(200);
    expect(saved.results[0]!.score).toBe(1);
    // The same chain with a detour: two teammates of the start who are also teammates of each other and of the second.
    const long = g.file.people.map((p) => p[0]).map((x) => [best[0]!, x, ...best.slice(1)]).find((c) => scoreChain(g, pair, c) !== null)!;
    saved.results = [];
    expect((await send("chain:nba", { score: 1, detail: { chain: long } })).status).toBe(200);
    expect(saved.results[0]!.score).toBeCloseTo((best.length - 1) / best.length);
  });

  it("counts giving up as 0, and refuses a chain that doesn't link", async () => {
    expect((await send("chain:nba", { score: 1, detail: { misses: 3 } })).status).toBe(200);
    expect(saved.results[0]!.score).toBe(0);
    saved.results = [];
    const { pair } = await pairOn(dayKey());
    expect((await send("chain:nba", { score: 1, detail: { chain: pair } })).status).toBe(400);
    expect((await send("chain:nope", { score: 1 })).status).toBe(404);
    expect(saved.results).toHaveLength(0);
  });

  it("scores a chain finished just after midnight against its own day", async () => {
    const yesterday = dayKey(new Date(Date.now() - 86_400_000));
    if (Date.parse(yesterday) < CHAIN_START) return; // there was no puzzle the day before launch
    const { best } = await pairOn(yesterday);
    expect((await send("chain:nba", { score: 1, day: yesterday, detail: { chain: best } })).status).toBe(200);
  });
});

describe("daily Letter Swap results", () => {
  const send = (body: object) => fetch(`${base}/swap/result`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ player: "player-abcdef12", ...body }) });
  const pair = () => dailySwap(swapDay(Date.parse(`${dayKey()}T00:00:00Z`)));

  it("scores the ladder itself, whatever the browser claims", async () => {
    const [a, b] = pair();
    expect((await send({ score: 0, detail: { ladder: bestLadder(a, b) } })).status).toBe(200);
    expect(saved.results[0]!.score).toBe(1);
    saved.results = [];
    expect((await send({ score: 1 })).status).toBe(200); // no ladder is a give-up
    expect(saved.results[0]!.score).toBe(0);
  });

  it("refuses a ladder that doesn't solve today's puzzle", async () => {
    const res = await send({ score: 1, detail: { ladder: pair() } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("That ladder doesn't solve today's puzzle");
    expect(saved.results).toHaveLength(0);
  });
});
