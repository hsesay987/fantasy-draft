import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const calls: any[] = [];
const room = { id: "r1", code: "ABC123", hostId: "u-1", settings: {}, participants: [{ userId: "u-1", user: { id: "u-1", name: "Tess" } }] };
vi.mock("../lib/prisma", () => ({
  default: {
    room: {
      findUnique: async (args: any) => { calls.push(args); return room; },
      update: async (args: any) => { calls.push(args); return room; },
    },
    roomParticipant: { deleteMany: async () => ({}) },
  },
}));
vi.mock("../middleware/auth", () => ({
  authRequired: (req: any, _res: any, next: any) => { req.userId = "u-1"; next(); },
}));
vi.mock("../socket", () => ({ getIo: () => null }));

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
