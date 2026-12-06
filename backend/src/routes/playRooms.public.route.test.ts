import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const reports: any[] = [];
vi.mock("../lib/prisma", () => ({
  default: {
    user: {
      findUnique: async ({ where }: any) =>
        where.usernameKey === "taken_one" ? { id: "u-2" } : where.id === "u-1" ? { username: "Tess_Plays" } : null,
    },
    roomReport: { create: async ({ data }: any) => { reports.push(data); return data; } },
  },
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
const post = (path: string, body: unknown, user?: string) => call("POST", path, body, user);
const setup = {
  format: "vote", pool: "icks",
  mission: { id: "m", title: "Would you rather", blurb: "", weights: {} },
  opts: { ...DEFAULT_OPTS, teamSize: 3, timerSeconds: null, rankSize: 5 },
  roles: [], loadout: null,
};

describe("public room routes", () => {
  let code = "";
  let host = "";
  const toks: Record<string, string> = {};

  it("seats a signed-in host under their username", async () => {
    const r = await post("", { setup, name: "whatever" }, "u-1");
    expect(r.status).toBe(200);
    code = r.data.code; host = r.data.token;
    expect(r.data.snapshot.seats[0]).toMatchObject({ name: "Tess_Plays", guest: false });
  });

  it("refuses a guest who takes someone's username", async () => {
    const r = await post(`/${code}/join`, { name: "Taken_One" });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/another player's username/);
  });

  it("lists the room once the host makes it public, and hides it again when unlisted", async () => {
    const bad = await post(`/${code}/listing`, { token: host, public: true, title: "retard night" });
    expect(bad.status).toBe(400);
    const ok = await post(`/${code}/listing`, { token: host, public: true, title: "Friday fun", size: 3 });
    expect(ok.status).toBe(200);
    let list = await call("GET", "/public");
    expect(list.data.rooms).toEqual([expect.objectContaining({ code, title: "Friday fun", size: 3, players: 1, joinable: true })]);
    await post(`/${code}/listing`, { token: host, public: false });
    list = await call("GET", "/public");
    expect(list.data.rooms).toEqual([]);
    await post(`/${code}/listing`, { token: host, public: true });
  });

  it("lets the host kick a guest, who can't come back", async () => {
    toks.Pat = (await post(`/${code}/join`, { name: "Pat" })).data.token;
    const notHost = await post(`/${code}/kick`, { token: toks.Pat, name: "Tess_Plays" });
    expect(notHost.status).toBe(400);
    const kicked = await post(`/${code}/kick`, { token: host, name: "Pat" });
    expect(kicked.status).toBe(200);
    expect(kicked.data.seats.map((s: any) => s.name)).toEqual(["Tess_Plays"]);
    const back = await post(`/${code}/join`, { name: "Pat2" });
    expect(back.status).toBe(400);
    expect(back.data.error).toMatch(/removed you/);
  });

  it("takes a report only from someone seated, about someone seated", async () => {
    const outsider = await post(`/${code}/report`, { token: "nope", reason: "rude" });
    expect(outsider.status).toBe(403);
    const ghost = await post(`/${code}/report`, { token: host, target: "Nobody", reason: "rude" });
    expect(ghost.status).toBe(400);
    const empty = await post(`/${code}/report`, { token: host, reason: "  " });
    expect(empty.status).toBe(400);
    const room = await post(`/${code}/report`, { token: host, reason: "Bad room name" });
    expect(room.status).toBe(200);
    expect(reports.at(-1)).toMatchObject({ roomCode: code, roomTitle: "Friday fun", targetName: null, reporterName: "Tess_Plays", reporterUserId: "u-1" });
  });
});

describe("auto-start", () => {
  it("starts the game when the last seat fills", async () => {
    const made = await post("", { setup, name: "Ann" });
    const code = made.data.code;
    await post(`/${code}/listing`, { token: made.data.token, public: true, size: 3, autoStart: true });
    await post(`/${code}/join`, { name: "Bob" });
    const last = await post(`/${code}/join`, { name: "Cy" });
    expect(last.status).toBe(200);
    await new Promise((r) => setTimeout(r, 50));
    const s = await call("GET", `/${code}?token=${encodeURIComponent(made.data.token)}`);
    expect(s.data.status).toBe("playing");
  });
});
