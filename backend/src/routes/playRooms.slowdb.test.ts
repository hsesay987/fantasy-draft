import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

// A database that never answers: name lookups must give up, not hold the room.
vi.mock("../lib/prisma", () => ({ default: { user: { findUnique: () => new Promise(() => {}) } } }));
vi.mock("../services/trivia.service", () => ({ getFeud: vi.fn(), getJeopardy: vi.fn(), isTriviaPool: () => false }));

import router from "./playRooms.route";

let server: Server, base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/", router);
  server = await new Promise<Server>((res) => { const s = app.listen(0, () => res(s)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const post = async (path: string, body: unknown) => {
  const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: (await r.json()) as { code: string } };
};

describe("rooms with a slow database", () => {
  it("still makes and joins rooms quickly", async () => {
    const t = Date.now();
    const made = await post("/", { name: "Ann", setup: { format: "vote", pool: "icks", pools: ["icks"] } });
    expect(made.status).toBe(200);
    expect((await post(`/${made.data.code}/join`, { name: "Bob" })).status).toBe(200);
    expect(Date.now() - t).toBeLessThan(5000);
  }, 15_000);
});
