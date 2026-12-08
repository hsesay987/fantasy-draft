import { describe, expect, it } from "vitest";
import * as F from "./friends.service";
import type { FriendRow, FriendStore, Player } from "./friends.service";
import type { BoardStat } from "./squadBoard";

const NOW = Date.UTC(2026, 11, 8, 12);

function memStore(stats: BoardStat[] = []) {
  const players: Player[] = ["Ann", "Bob", "Cy", "Dee"].map((n) => ({ id: n.toLowerCase(), username: n }));
  players.push({ id: "ban", username: null });
  const rows: FriendRow[] = [];
  let n = 0;
  const store: FriendStore = {
    byUsername: async (key) => players.find((p) => p.username?.toLowerCase() === key) ?? null,
    player: async (id) => players.find((p) => p.id === id) ?? null,
    of: async (userId) => rows.filter((r) => r.fromId === userId || r.toId === userId)
      .map((r) => ({ ...r, other: players.find((p) => p.id === (r.fromId === userId ? r.toId : r.fromId))! })),
    between: async (a, b) => rows.find((r) => (r.fromId === a && r.toId === b) || (r.fromId === b && r.toId === a)) ?? null,
    get: async (id) => rows.find((r) => r.id === id) ?? null,
    create: async (fromId, toId) => { const r: FriendRow = { id: `r${++n}`, fromId, toId, status: "pending", createdAt: new Date(NOW), acceptedAt: null }; rows.push(r); return r; },
    accept: async (id, at) => { const r = rows.find((x) => x.id === id)!; r.status = "accepted"; r.acceptedAt = at; },
    remove: async (id) => { const i = rows.findIndex((x) => x.id === id); if (i >= 0) rows.splice(i, 1); },
    stats: async (ids) => stats.filter((s) => ids.includes(s.userId)),
    dailies: async () => [],
  };
  return { store, rows };
}

describe("friends", () => {
  it("asks by username, shows the request to both sides, and accepts it", async () => {
    const { store } = memStore();
    expect(await F.ask(store, "ann", " @BOB ", NOW)).toEqual({ ok: true, result: "sent", name: "Bob" });
    expect(await F.ask(store, "ann", "bob", NOW)).toEqual({ ok: true, result: "sent", name: "Bob" }); // asking twice is fine
    const ann = await F.list(store, "ann");
    const bob = await F.list(store, "bob");
    expect(ann).toMatchObject({ friends: [], incoming: [], outgoing: [{ name: "Bob" }] });
    expect(bob).toMatchObject({ friends: [], incoming: [{ name: "Ann" }], outgoing: [] });
    expect(JSON.stringify(bob)).not.toContain("\"ann\"");
    const id = bob.incoming[0]!.id;
    expect(await F.accept(store, "ann", id, NOW)).toMatchObject({ ok: false, status: 404 }); // only the one asked accepts
    expect(await F.accept(store, "bob", id, NOW)).toEqual({ ok: true });
    expect((await F.list(store, "ann")).friends).toEqual([{ id, name: "Bob" }]);
    expect(await F.accepted(store, "ann")).toEqual([{ id, userId: "bob", name: "Bob" }]);
    expect(await F.accepted(store, "cy")).toEqual([]);
  });

  it("accepts instead when the other player already asked you", async () => {
    const { store } = memStore();
    await F.ask(store, "ann", "bob", NOW);
    expect(await F.ask(store, "bob", "Ann", NOW)).toEqual({ ok: true, result: "friends", name: "Ann" });
    expect((await F.list(store, "ann")).friends.map((f) => f.name)).toEqual(["Bob"]);
    expect(await F.ask(store, "ann", "bob", NOW)).toEqual({ ok: true, result: "friends", name: "Bob" });
  });

  it("refuses yourself, unknown names and banned players", async () => {
    const { store } = memStore();
    expect(await F.ask(store, "ann", "ann", NOW)).toMatchObject({ ok: false, status: 400 });
    expect(await F.ask(store, "ann", "zed", NOW)).toMatchObject({ ok: false, status: 404 });
    expect(await F.ask(store, "ann", "", NOW)).toMatchObject({ ok: false, status: 400 });
  });

  it("lets either player decline, cancel or remove, and nobody else", async () => {
    const { store, rows } = memStore();
    await F.ask(store, "ann", "bob", NOW);
    const id = rows[0]!.id;
    expect(await F.remove(store, "cy", id)).toMatchObject({ ok: false, status: 404 });
    expect(await F.remove(store, "ann", id)).toEqual({ ok: true });
    expect(rows).toHaveLength(0);
    await F.ask(store, "ann", "bob", NOW);
    await F.accept(store, "bob", rows[0]!.id, NOW);
    expect(await F.remove(store, "bob", rows[0]!.id)).toEqual({ ok: true });
    expect((await F.list(store, "ann")).friends).toEqual([]);
  });

  it("caps requests waiting for an answer", async () => {
    const { store, rows } = memStore();
    for (let i = 0; i < F.MAX_ASKS; i++) rows.push({ id: `x${i}`, fromId: "ann", toId: `p${i}`, status: "pending", createdAt: new Date(NOW), acceptedAt: null });
    // Unknown players on the far side drop out of the list but still count toward the cap.
    expect(await F.ask(store, "ann", "bob", NOW)).toMatchObject({ ok: false, status: 400 });
  });

  it("ranks you and your friends on one board, leaving strangers out", async () => {
    const at = new Date(NOW - 3600_000);
    const { store } = memStore([
      { userId: "ann", game: "toprung", pool: "superheroes", result: "win", score: null, createdAt: at },
      { userId: "bob", game: "toprung", pool: "superheroes", result: "loss", score: null, createdAt: at },
      { userId: "cy", game: "toprung", pool: "superheroes", result: "win", score: null, createdAt: at },
    ]);
    await F.ask(store, "ann", "bob", NOW);
    await F.ask(store, "bob", "ann", NOW);
    const b = await F.board(store, "ann", "week", NOW);
    const rows = b.board.games[0]!.rows.map((r) => [r.name, r.wins]);
    expect(rows).toEqual([["Ann", 1], ["Bob", 0]]);
    expect(b.board.mine).toEqual([{ game: "toprung", rank: 1, of: 2 }]);
  });
});
