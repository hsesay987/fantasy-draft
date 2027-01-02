import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

vi.mock("../lib/prisma", () => ({
  default: { user: { findUnique: async ({ where }: any) => (where.usernameKey === "taken_one" ? { id: "u-2" } : where.id === "u-1" ? { username: "Tess_Plays" } : null) } },
}));
vi.mock("../services/trivia.service", () => ({ getFeud: vi.fn(), getJeopardy: vi.fn(), isTriviaPool: () => false }));

import router from "./playRooms.route";
import { DEFAULT_OPTS } from "../shared/play/types";

let server: Server;
let base = "";
beforeAll(async () => {
  vi.stubEnv("JEV_API_KEY", "");
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => { if (req.headers["x-user"]) req.userId = req.headers["x-user"]; next(); });
  app.use("/play-rooms", router);
  await new Promise<void>((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/play-rooms`;
});
afterAll(() => { vi.unstubAllEnvs(); server.close(); });

const call = async (method: string, path: string, body?: unknown, user?: string) => {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (user) headers["x-user"] = user;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: (await res.json()) as any };
};
const setup = (pool: string) => ({
  format: "vote", pool,
  mission: { id: "m", title: "Would you rather", blurb: "", weights: {} },
  opts: { ...DEFAULT_OPTS, teamSize: 3, timerSeconds: null, rankSize: 5 },
  roles: [], loadout: null,
});

describe("online matchmaking routes", () => {
  it("never pairs strangers in a game for private rooms only", async () => {
    for (const format of ["tallorder", "punchline"]) {
      const r = await call("POST", "/match", { setup: { format, pool: format === "tallorder" ? "tallorder" : "classic", opts: {} }, name: "Ann" });
      expect(r.status, format).toBe(400);
      expect(r.data.error).toMatch(/private room/);
    }
  });

  it("refuses a search with no game or no name", async () => {
    expect((await call("POST", "/match", { name: "Ann" })).status).toBe(400);
    expect((await call("POST", "/match", { setup: setup("icks"), name: " " })).status).toBe(400);
  });

  it("refuses a guest under someone's username", async () => {
    const r = await call("POST", "/match", { setup: setup("icks"), name: "Taken_One" });
    expect(r.status).toBe(400);
  });

  it("matches two players who want the same game into a started room", async () => {
    const a = await call("POST", "/match", { setup: setup("icks"), name: "whoever" }, "u-1");
    expect(a.data).toMatchObject({ status: "waiting", waiting: 1, need: 2 });
    const b = await call("POST", "/match", { setup: setup("icks"), name: "Tess_Plays2" });
    expect(b.data.status).toBe("matched");
    const a2 = await call("GET", `/match/${a.data.ticket}`);
    expect(a2.data).toMatchObject({ status: "matched", code: b.data.code });
    const room = await call("GET", `/${b.data.code}?token=${a2.data.token}`);
    expect(room.data.status).toBe("playing");
    expect(room.data.me).toBe("Tess_Plays");
    expect(room.data.listing ?? null).toBeNull();
  });

  it("numbers a second guest with the same name", async () => {
    const a = await call("POST", "/match", { setup: setup("ultimatum"), name: "Ann" });
    const b = await call("POST", "/match", { setup: setup("ultimatum"), name: "Ann" });
    const room = await call("GET", `/${b.data.code}?token=${b.data.token}`);
    expect(room.data.seats.map((s: any) => s.name).sort()).toEqual(["Ann", "Ann 2"]);
    expect(a.data.status).toBe("waiting");
  });

  it("lets a player cancel the search", async () => {
    const a = await call("POST", "/match", { setup: setup("happen"), name: "Cy" });
    await call("POST", `/match/${a.data.ticket}/cancel`);
    expect((await call("GET", `/match/${a.data.ticket}`)).data).toEqual({ status: "gone" });
  });
});
