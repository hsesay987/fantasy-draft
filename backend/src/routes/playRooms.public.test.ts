import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// These tests check the gates as they are once Pro is on sale.
vi.hoisted(() => { process.env.PRO_LAUNCHED = "1"; });

// The tier comes from the request: a "Bearer pro" or "Bearer free" header stands in for a signed-in account.
vi.mock("../services/usage.store", () => ({
  tierForUser: async (id?: string) => (id ? (id === "pro" ? "pro" : "free") : "guest"),
  prismaUsageStore: { bump: async () => 1, counts: async () => ({}) },
}));

import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import router from "./playRooms.route";

let server: Server, base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req: express.Request & { userId?: string }, _res, next) => { const a = req.headers.authorization; if (a?.startsWith("Bearer ")) req.userId = a.slice(7); next(); });
  app.use("/", router);
  server = await new Promise<Server>((res) => { const s = app.listen(0, () => res(s)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const post = async (path: string, body: unknown, user?: string) => {
  const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...(user ? { Authorization: `Bearer ${user}` } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, data: (await r.json()) as { code: string; error?: string } };
};
const setup = { format: "vote", pool: "icks", pools: ["icks"] };

describe("public party rooms", () => {
  it("only lets a signed-in host list a room, and lists it while it has seats", async () => {
    expect((await post("/", { name: "Ann", setup, public: true })).status).toBe(401);
    const made = await post("/", { name: "Ann", setup, public: true }, "free");
    expect(made.status).toBe(200);
    const list = (await fetch(`${base}/public`).then((r) => r.json())) as { rooms: { code: string }[] };
    expect(list.rooms.map((r) => r.code)).toContain(made.data.code);
  });

  it("lets anyone join a private room by code, but only accounts join a public one", async () => {
    const priv = await post("/", { name: "Ann", setup });
    expect((await post(`/${priv.data.code}/join`, { name: "Bob" })).status).toBe(200);
    const pub = await post("/", { name: "Ann", setup, public: true }, "free");
    expect((await post(`/${pub.data.code}/join`, { name: "Bob" })).status).toBe(401);
    expect((await post(`/${pub.data.code}/join`, { name: "Bob" }, "free")).status).toBe(200);
  });

  it("keeps mixed topics for Pro hosts", async () => {
    const mixed = { format: "vote", pool: "icks", pools: ["icks", "wrong"] };
    expect((await post("/", { name: "Ann", setup: mixed }, "free")).status).toBe(402);
    expect((await post("/", { name: "Ann", setup: mixed }, "pro")).status).toBe(200);
  });
});
