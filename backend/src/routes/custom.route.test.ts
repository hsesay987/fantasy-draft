import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.hoisted(() => { process.env.DATABASE_URL ??= "postgresql://test@127.0.0.1:1/none"; });
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import customRouter from "./custom.route";

let server: Server;
let base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/custom", customRouter);
  await new Promise<void>((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/custom`;
});
afterAll(() => { server.close(); });

const post = (path: string, body: unknown) => fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("custom game votes and reports", () => {
  it("need an account", async () => {
    expect((await post("/abcd2345/rate", { voter: "anon-voter-123", value: 1 })).status).toBe(401);
    expect((await post("/abcd2345/report", { voter: "anon-voter-123", reason: "spam" })).status).toBe(401);
  });
});
