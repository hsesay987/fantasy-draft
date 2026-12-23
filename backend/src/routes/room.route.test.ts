import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const calls: any[] = [];
const emits: { to: string; event: string }[] = [];
const room = { id: "r1", code: "ABC123", hostId: "u-1", settings: {}, participants: [{ userId: "u-1", user: { id: "u-1", name: "Tess" } }] };
vi.mock("../lib/prisma", () => ({
  default: {
    room: {
      findUnique: async (args: any) => { calls.push(args); return room; },
      update: async (args: any) => { calls.push(args); return room; },
    },
    user: { findUnique: async ({ where }: any) => ({ id: where.id }) },
    roomParticipant: { deleteMany: async () => ({}), create: async () => ({}), count: async () => 2 },
  },
}));
vi.mock("../middleware/auth", () => ({
  authRequired: (req: any, _res: any, next: any) => { req.userId = req.headers["x-user"] || "u-1"; next(); },
}));
vi.mock("../socket", () => ({ getIo: () => ({ to: (to: string) => ({ emit: (event: string) => { emits.push({ to, event }); } }) }) }));

import router from "./room.route";

let server: Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/rooms", router);
  await new Promise<void>((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/rooms`;
});
afterAll(() => { server.close(); });

// Every participant include must pick public fields only, never the whole User row.
function userIncludes(args: any): any[] {
  const out: any[] = [];
  const walk = (v: any) => {
    if (!v || typeof v !== "object") return;
    if ("user" in v && v.user !== undefined) out.push(v.user);
    for (const k of Object.keys(v)) walk(v[k]);
  };
  walk(args?.include);
  return out;
}

describe("room routes keep account fields private", () => {
  it("GET /:code selects only public user fields", async () => {
    calls.length = 0;
    const res = await fetch(`${base}/ABC123`);
    expect(res.status).toBe(200);
    const users = calls.flatMap(userIncludes);
    expect(users.length).toBeGreaterThan(0);
    for (const u of users) {
      expect(u).not.toBe(true);
      expect(Object.keys(u.select).sort()).toEqual(["id", "name", "username"]);
    }
  });

  it("kick selects only public user fields", async () => {
    calls.length = 0;
    const res = await fetch(`${base}/ABC123/kick`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: "u-2" }) });
    expect(res.status).toBe(200);
    const users = calls.flatMap(userIncludes);
    expect(users.length).toBeGreaterThan(0);
    for (const u of users) expect(u).not.toBe(true);
  });
});

// The lobby only polls slowly while its socket is up, so every change to who is in
// the room must be pushed as room:update.
describe("room routes push room:update when players change", () => {
  const post = (path: string, user: string, body: unknown = {}) =>
    fetch(`${base}/ABC123${path}`, { method: "POST", headers: { "content-type": "application/json", "x-user": user }, body: JSON.stringify(body) });

  it("on join", async () => {
    emits.length = 0;
    expect((await post("/join", "u-2")).status).toBe(200);
    expect(emits).toContainEqual({ to: "room:ABC123", event: "room:update" });
  });

  it("on leave", async () => {
    emits.length = 0;
    expect((await post("/leave", "u-2")).status).toBe(200);
    expect(emits).toContainEqual({ to: "room:ABC123", event: "room:update" });
  });

  it("on kick", async () => {
    emits.length = 0;
    expect((await post("/kick", "u-1", { userId: "u-2" })).status).toBe(200);
    expect(emits).toContainEqual({ to: "room:ABC123", event: "room:update" });
  });
});
