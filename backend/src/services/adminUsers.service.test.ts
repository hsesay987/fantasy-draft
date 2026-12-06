import { beforeEach, describe, expect, it } from "vitest";
import * as A from "./adminUsers.service";

let store: ReturnType<typeof A.memoryAdminStore>;
beforeEach(() => {
  store = A.memoryAdminStore([
    { id: "own", email: "owner@x.test", name: "Olive", isAdmin: true, isOwner: true },
    { id: "adm", email: "admin@x.test", name: "Ada", isAdmin: true, isOwner: false },
    { id: "pla", email: "Player@X.test", name: "Pat", isAdmin: false, isOwner: false },
  ]);
});

describe("admin roles", () => {
  it("lists admins and owners only", async () => {
    const r = await A.list(store);
    expect(r.admins.map((a) => [a.id, a.isOwner])).toEqual([["own", true], ["adm", false]]);
  });

  it("lets an owner make someone an admin by email, any case", async () => {
    const r = await A.grant(store, "own", " player@x.TEST ", "admin");
    expect(r.ok).toBe(true);
    expect((await store.byId("pla"))).toMatchObject({ isAdmin: true, isOwner: false });
    expect((await A.history(store)).changes[0]).toMatchObject({ userId: "pla", byId: "own", action: "admin", name: "Pat", byName: "Olive" });
  });

  it("makes an owner an admin too", async () => {
    await A.grant(store, "own", "player@x.test", "owner");
    expect(await store.byId("pla")).toMatchObject({ isAdmin: true, isOwner: true });
  });

  it("refuses admins who are not owners", async () => {
    expect(await A.grant(store, "adm", "player@x.test", "admin")).toMatchObject({ ok: false, status: 403 });
    expect(await A.revoke(store, "adm", "own", "admin")).toMatchObject({ ok: false, status: 403 });
  });

  it("needs an existing account and a known role", async () => {
    expect(await A.grant(store, "own", "nobody@x.test", "admin")).toMatchObject({ ok: false, status: 404 });
    expect(await A.grant(store, "own", "player@x.test", "god")).toMatchObject({ ok: false, status: 400 });
  });

  it("removing admin also removes owner; removing owner keeps admin", async () => {
    await A.grant(store, "own", "player@x.test", "owner");
    await A.revoke(store, "own", "pla", "owner");
    expect(await store.byId("pla")).toMatchObject({ isAdmin: true, isOwner: false });
    await A.revoke(store, "own", "pla", "admin");
    expect(await store.byId("pla")).toMatchObject({ isAdmin: false, isOwner: false });
    expect((await A.history(store)).changes.map((c) => c.action)).toEqual(["unadmin", "unowner", "owner"]);
  });

  it("never lets anyone change their own role", async () => {
    expect(await A.revoke(store, "own", "own", "owner")).toMatchObject({ ok: false, status: 400 });
    expect(await A.grant(store, "own", "owner@x.test", "admin")).toMatchObject({ ok: false, status: 400 });
  });

  it("keeps at least one owner", async () => {
    await A.grant(store, "own", "player@x.test", "owner");
    expect((await A.revoke(store, "pla", "own", "owner")).ok).toBe(true);
    expect(await A.revoke(store, "own", "pla", "owner")).toMatchObject({ ok: false, status: 403 }); // own is no longer an owner
    expect((await store.byId("pla"))?.isOwner).toBe(true);
  });
});

describe("all users", () => {
  it("lists everyone, newest first, searchable by name or email, 50 a page", async () => {
    const all = await A.users(store, {});
    expect(all.total).toBe(3);
    expect(all.users.map((u) => u.id)).toEqual(["pla", "adm", "own"]);
    expect((await A.users(store, { q: "ADA" })).users.map((u) => u.id)).toEqual(["adm"]);
    expect((await A.users(store, { q: "x.test", page: "2" })).users).toEqual([]);
    expect(A.PAGE).toBe(50);
  });
});
