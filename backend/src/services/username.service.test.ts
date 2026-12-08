import { beforeEach, describe, expect, it } from "vitest";
import * as U from "./username.service";

const DAY = 86_400_000;
const ok = async () => ({ ok: true as const });
const rude = async (t: unknown[]) => (String(t[0]).includes("rude") ? { ok: false as const, reason: "Pick a kinder name." } : { ok: true as const });
let store: ReturnType<typeof U.memoryUsernameStore>;
beforeEach(() => {
  store = U.memoryUsernameStore([{ id: "a", username: "Taken", usernameChangedAt: new Date(0) }, { id: "b", username: null, usernameChangedAt: null }]);
});

describe("picking a username", () => {
  it("says whether a name is free, ignoring case", async () => {
    expect(await U.available(store, ok, "taken")).toMatchObject({ ok: true, free: false });
    expect(await U.available(store, ok, "Fresh_1")).toMatchObject({ ok: true, free: true });
    expect(await U.available(store, ok, "x")).toMatchObject({ ok: true, free: false, reason: expect.stringContaining("3 to 20") });
    expect(await U.available(store, rude, "rudebob")).toMatchObject({ free: false, reason: "Pick a kinder name." });
  });

  it("sets the first name at once", async () => {
    expect(await U.setUsername(store, ok, "b", " NewKid ", new Date(10 * DAY))).toMatchObject({ ok: true, username: "NewKid" });
    expect(await store.get("b")).toMatchObject({ username: "NewKid" });
  });

  it("refuses a name someone else has, in any case", async () => {
    expect(await U.setUsername(store, ok, "b", "TAKEN", new Date())).toMatchObject({ ok: false, status: 409 });
  });

  it("lets a player change the case of their own name any time", async () => {
    expect(await U.setUsername(store, ok, "a", "TAKEN", new Date(1))).toMatchObject({ ok: true, username: "TAKEN" });
  });

  it("allows a different name only once every 30 days", async () => {
    expect(await U.setUsername(store, ok, "a", "Other", new Date(29 * DAY))).toMatchObject({ ok: false, status: 429 });
    expect(await U.setUsername(store, ok, "a", "Other", new Date(30 * DAY))).toMatchObject({ ok: true });
  });

  it("refuses rude or badly formed names", async () => {
    expect(await U.setUsername(store, rude, "b", "rudebob", new Date())).toMatchObject({ ok: false, status: 400 });
    expect(await U.setUsername(store, ok, "b", "admin", new Date())).toMatchObject({ ok: false, status: 400 });
  });
});
