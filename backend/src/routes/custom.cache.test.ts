import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.hoisted(() => { process.env.DATABASE_URL ??= "postgresql://test@127.0.0.1:1/none"; });
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const loads = { lineup: 0, browse: [] as unknown[] };
vi.mock("../services/customGames.store", () => ({ prismaCustomStore: {} }));
type Mw = (req: { userId?: string }, res: unknown, next: () => void) => void;
vi.mock("../middleware/auth", () => {
  const pass: Mw = (_req, _res, next) => next();
  const signedIn: Mw = (req, _res, next) => { req.userId = "u-1"; next(); };
  return { authOptional: pass, authRequired: signedIn, adminRequired: pass };
});
vi.mock("../services/customGames.service", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  lineup: async () => { loads.lineup++; return { games: [] }; },
  browse: async (_s: unknown, q: unknown) => { loads.browse.push(q); return { games: [], more: false }; },
  unpublish: async () => ({ ok: true }),
}));

import router from "./custom.route";

let server: Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/custom", router);
  await new Promise<void>((r) => { server = app.listen(0, "127.0.0.1", r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/custom`;
});
afterAll(() => { server.close(); });

describe("community lists from memory", () => {
  it("reads the lineup once, lets browsers keep it, and reads again after a game is unpublished", async () => {
    const a = await fetch(`${base}/lineup`);
    expect(a.status).toBe(200);
    await fetch(`${base}/lineup`);
    expect(loads.lineup).toBe(1);
    expect(a.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=120");
    expect((await fetch(`${base}/g1/unpublish`, { method: "POST" })).status).toBe(200);
    await fetch(`${base}/lineup`);
    expect(loads.lineup).toBe(2);
  });

  it("keeps one copy per search and passes only the known query values on", async () => {
    expect((await fetch(`${base}?sort=new&q=naruto&junk=1`)).status).toBe(200);
    await fetch(`${base}?q=naruto&sort=new`);
    await fetch(`${base}?q=bleach`);
    expect(loads.browse).toEqual([{ sort: "new", q: "naruto" }, { q: "bleach" }]);
  });
});
