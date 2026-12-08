import { describe, expect, it } from "vitest";
import * as G from "./groups.service";
import type { DeckInfo, GroupRow, GroupStore, MemberRow, NightRow, RsvpRow } from "./groups.service";
import { zonedToUtc } from "../shared/topicDraft/gameNights";

/** An in-memory store, enough for the service's rules. */
function memStore(decks: DeckInfo[] = []) {
  const groups: GroupRow[] = [], members: MemberRow[] = [], nights: NightRow[] = [], rsvps: RsvpRow[] = [];
  const names: Record<string, string> = { ann: "Ann", bob: "Bob", cy: "Cy", dee: "Dee" };
  let id = 0, t = 0;
  const store: GroupStore = {
    groupsOf: async (u) => members.filter((m) => m.userId === u).map((m) => ({ group: groups.find((g) => g.id === m.groupId)!, role: m.role, members: members.filter((x) => x.groupId === m.groupId).length })),
    group: async (gid) => groups.find((g) => g.id === gid) ?? null,
    byInvite: async (c) => groups.find((g) => g.inviteCode === c) ?? null,
    members: async (gid) => members.filter((m) => m.groupId === gid),
    createGroup: async (name, inviteCode, ownerId) => {
      const g = { id: `g${++id}`, name, inviteCode, createdAt: new Date() };
      groups.push(g);
      members.push({ groupId: g.id, userId: ownerId, role: "owner", joinedAt: new Date(++t), username: names[ownerId] ?? null });
      return g;
    },
    addMember: async (gid, u, role) => void members.push({ groupId: gid, userId: u, role, joinedAt: new Date(++t), username: names[u] ?? null }),
    removeMember: async (gid, u) => void members.splice(members.findIndex((m) => m.groupId === gid && m.userId === u), 1),
    setRole: async (gid, u, role) => void (members.find((m) => m.groupId === gid && m.userId === u)!.role = role),
    updateGroup: async (gid, patch) => void Object.assign(groups.find((g) => g.id === gid)!, patch),
    deleteGroup: async (gid) => {
      groups.splice(groups.findIndex((g) => g.id === gid), 1);
      for (let i = members.length - 1; i >= 0; i--) if (members[i]!.groupId === gid) members.splice(i, 1);
    },
    nights: async (gid) => nights.filter((n) => n.groupId === gid),
    night: async (nid) => nights.find((n) => n.id === nid) ?? null,
    createNight: async (n) => {
      const row = { ...n, id: `n${++id}`, roomCode: null, roomOpenedAt: null };
      nights.push(row);
      return row;
    },
    updateNight: async (nid, patch) => void Object.assign(nights.find((n) => n.id === nid)!, patch),
    deleteNight: async (nid) => void nights.splice(nights.findIndex((n) => n.id === nid), 1),
    rsvps: async (ids) => rsvps.filter((r) => ids.includes(r.nightId)),
    setRsvp: async (r) => {
      const i = rsvps.findIndex((x) => x.nightId === r.nightId && x.userId === r.userId);
      if (i >= 0) rsvps[i] = r; else rsvps.push(r);
    },
    deck: async (slug) => decks.find((d) => d.slug === slug) ?? null,
    stats: async (ids) => [
      { userId: "ann", game: "vote", pool: "icks", result: "win", score: null, createdAt: new Date(NOW - 86_400_000) },
      { userId: "dee", game: "vote", pool: "icks", result: "win", score: null, createdAt: new Date(NOW - 86_400_000) },
    ].filter((s) => ids.includes(s.userId)),
    dailies: async () => [],
  };
  return { store, groups, members, nights };
}
const ok = async () => ({ ok: true });
const NOW = Date.parse("2026-12-08T12:00:00Z");
const friday = { title: "Friday games", date: "2026-12-11", time: "20:00", timeZone: "America/New_York", repeat: "weekly", note: "Bring snacks" };
const none = () => false;

async function crew(decks: DeckInfo[] = []) {
  const s = memStore(decks);
  const made = await G.create(s.store, ok, "ann", "  The   Crew ");
  if (!made.ok) throw new Error(made.error);
  const code = s.groups[0]!.inviteCode;
  await G.join(s.store, "bob", code);
  await G.join(s.store, "cy", code);
  return { ...s, gid: made.group.id, code };
}

describe("friend groups", () => {
  it("makes a group, joins it by the invite link, and lists members by name only", async () => {
    const { store, gid, code } = await crew();
    expect(await G.preview(store, code)).toEqual({ ok: true, group: { id: gid, name: "The Crew", members: 3 } });
    const v = await G.view(store, "bob", gid, NOW, none);
    if (!v.ok) throw new Error();
    expect(v.group.name).toBe("The Crew");
    expect(v.group.owner).toBe(false);
    expect(v.group.members.map((m) => [m.name, m.owner, m.me])).toEqual([["Ann", true, false], ["Bob", false, true], ["Cy", false, false]]);
    expect(JSON.stringify(v)).not.toContain("\"bob\"");
    expect(await G.view(store, "dee", gid, NOW, none)).toMatchObject({ ok: false, status: 404 });
    expect((await G.join(store, "bob", code)).ok).toBe(true); // joining twice is fine
    expect(await G.join(store, "dee", "nope")).toMatchObject({ ok: false, status: 404 });
  });

  it("lets only the owner rename, remove people and make a new invite link", async () => {
    const { store, gid, code, members } = await crew();
    expect(await G.rename(store, ok, "bob", gid, "Mine")).toMatchObject({ ok: false, status: 403 });
    expect(await G.rename(store, ok, "ann", gid, "Game Club")).toEqual({ ok: true });
    const fresh = await G.newInvite(store, "ann", gid);
    expect(fresh.ok && fresh.inviteCode !== code).toBe(true);
    expect(await G.join(store, "dee", code)).toMatchObject({ ok: false, status: 404 });
    expect(await G.removeMember(store, "ann", gid, G.memberKey(gid, "cy"))).toEqual({ ok: true });
    expect(members.map((m) => m.userId)).toEqual(["ann", "bob"]);
    expect(await G.removeMember(store, "ann", gid, G.memberKey(gid, "ann"))).toMatchObject({ ok: false });
  });

  it("passes the group on when the owner leaves, and deletes it when the last one goes", async () => {
    const { store, gid, groups, members } = await crew();
    await G.leave(store, "ann", gid);
    expect(members.find((m) => m.userId === "bob")?.role).toBe("owner");
    await G.leave(store, "bob", gid);
    await G.leave(store, "cy", gid);
    expect(groups).toHaveLength(0);
  });

  it("shares one room for the squad while it runs", async () => {
    const { store, gid } = await crew();
    let alive = new Set(["ABCDE", "FGHIJ"]);
    const isAlive = (c: string) => alive.has(c);
    expect(await G.openGroupRoom(store, "bob", gid, "abcde", NOW, isAlive)).toEqual({ ok: true, room: "ABCDE" });
    expect(await G.openGroupRoom(store, "cy", gid, "FGHIJ", NOW, isAlive)).toEqual({ ok: true, room: "ABCDE" });
    expect(await G.openGroupRoom(store, "dee", gid, "FGHIJ", NOW, isAlive)).toMatchObject({ ok: false, status: 404 });
    let v = await G.view(store, "ann", gid, NOW, isAlive);
    expect(v.ok && v.group.room).toBe("ABCDE");
    alive = new Set(["FGHIJ"]);
    v = await G.view(store, "ann", gid, NOW, isAlive);
    expect(v.ok && v.group.room).toBeNull();
    expect(await G.openGroupRoom(store, "cy", gid, "FGHIJ", NOW, isAlive)).toEqual({ ok: true, room: "FGHIJ" });
  });

  it("shows the squad's boards to members only, with members' names", async () => {
    const { store, gid } = await crew();
    const b = await G.board(store, "bob", gid, "week", NOW);
    if (!b.ok) throw new Error(b.error);
    expect(b.board.period).toBe("week");
    expect(b.board.games[0]!.rows.map((r) => r.name)).toEqual(["Ann"]);
    expect(b.board.mine).toEqual([]);
    const fallback = await G.board(store, "ann", gid, "nonsense", NOW);
    expect(fallback.ok && fallback.board.period).toBe("month");
    expect(await G.board(store, "dee", gid, "week", NOW)).toMatchObject({ ok: false, status: 404 });
  });

  it("refuses names the moderation check blocks", async () => {
    const s = memStore();
    expect(await G.create(s.store, async () => ({ ok: false, reason: "Not that name" }), "ann", "rude")).toEqual({ ok: false, status: 400, error: "Not that name" });
    expect(await G.create(s.store, ok, "ann", "   ")).toMatchObject({ ok: false, error: "Give the group a name." });
  });
});

describe("game nights", () => {
  it("plans a weekly night with the next date, and asks again each week", async () => {
    const { store, gid } = await crew();
    const planned = await G.planNight(store, ok, "bob", gid, friday);
    if (!planned.ok) throw new Error(planned.error);
    const id = planned.night.id;
    expect(await G.rsvp(store, "ann", id, "yes", NOW)).toEqual({ ok: true });
    expect(await G.rsvp(store, "cy", id, "maybe", NOW)).toEqual({ ok: true });
    expect(await G.rsvp(store, "cy", id, "later", NOW)).toMatchObject({ ok: false });
    let v = await G.view(store, "ann", gid, NOW, none);
    if (!v.ok) throw new Error();
    const n = v.group.nights[0]!;
    expect(n).toMatchObject({ title: "Friday games", host: { name: "Bob", me: false }, next: "2026-12-12T01:00:00.000Z", canEdit: true, roomTime: false, room: null });
    expect(n.going).toEqual({ yes: ["Ann"], maybe: ["Cy"], no: [], mine: "yes" });
    // A week later the answers start over.
    v = await G.view(store, "ann", gid, Date.parse("2026-12-14T12:00:00Z"), none);
    if (!v.ok) throw new Error();
    expect(v.group.nights[0]!.next).toBe("2026-12-19T01:00:00.000Z");
    expect(v.group.nights[0]!.going).toEqual({ yes: [], maybe: [], no: [], mine: null });
  });

  it("lets only the host or the owner change or cancel a night", async () => {
    const { store, gid, nights } = await crew();
    const planned = await G.planNight(store, ok, "bob", gid, friday);
    if (!planned.ok) throw new Error();
    expect(await G.editNight(store, ok, "cy", planned.night.id, { ...friday, title: "Mine" })).toMatchObject({ ok: false, status: 403 });
    expect(await G.editNight(store, ok, "bob", planned.night.id, { ...friday, time: "19:30" })).toEqual({ ok: true });
    expect(nights[0]!.time).toBe("19:30");
    expect(await G.cancelNight(store, "cy", planned.night.id)).toMatchObject({ ok: false, status: 403 });
    expect(await G.cancelNight(store, "ann", planned.night.id)).toEqual({ ok: true });
    expect(nights).toHaveLength(0);
  });

  it("hides a one-off night once it's over", async () => {
    const { store, gid } = await crew();
    await G.planNight(store, ok, "ann", gid, { ...friday, repeat: "none" });
    const later = await G.view(store, "ann", gid, Date.parse("2026-12-13T00:00:00Z"), none);
    expect(later.ok && later.group.nights).toEqual([]);
  });

  it("prepares a deck: the host's own (even unpublished) or a published one, in a game that plays it", async () => {
    const decks: DeckInfo[] = [
      { slug: "mine0001", title: "Office lists", kind: "dodge", status: "draft", authorId: "bob" },
      { slug: "pub00001", title: "Movie board", kind: "summit", status: "published", authorId: "dee" },
      { slug: "draft002", title: "Dee's draft", kind: "vote", status: "draft", authorId: "dee" },
    ];
    const { store, gid } = await crew(decks);
    expect(await G.planNight(store, ok, "bob", gid, { ...friday, deckSlug: "mine0001" })).toMatchObject({ ok: true });
    expect(await G.planNight(store, ok, "cy", gid, { ...friday, deckSlug: "mine0001" })).toMatchObject({ ok: false, status: 400 });
    expect(await G.planNight(store, ok, "cy", gid, { ...friday, deckSlug: "draft002" })).toMatchObject({ ok: false });
    expect(await G.planNight(store, ok, "cy", gid, { ...friday, deckSlug: "pub00001", format: "toprung" })).toMatchObject({ ok: true });
    expect(await G.planNight(store, ok, "cy", gid, { ...friday, deckSlug: "pub00001", format: "vote" })).toMatchObject({ ok: false, error: "That deck doesn't play in a room game." });
    const v = await G.view(store, "ann", gid, NOW, none);
    if (!v.ok) throw new Error();
    expect(v.group.nights.map((n) => n.deck)).toEqual([
      { slug: "mine0001", title: "Office lists", format: "dodge", unpublished: true },
      { slug: "pub00001", title: "Movie board", format: "toprung", unpublished: false },
    ]);
  });

  it("opens the room from an hour before, and keeps the first room opened", async () => {
    const { store, gid } = await crew();
    const planned = await G.planNight(store, ok, "bob", gid, friday);
    if (!planned.ok) throw new Error();
    const start = zonedToUtc("2026-12-11", "20:00", "America/New_York").getTime();
    const alive = (c: string) => c === "ABCDE" || c === "FGHIJ";
    expect(await G.openRoom(store, "cy", planned.night.id, "ABCDE", start - 2 * 3600_000, alive)).toMatchObject({ ok: false });
    expect(await G.openRoom(store, "cy", planned.night.id, "ZZZZZ", start - 30 * 60_000, alive)).toMatchObject({ ok: false, error: "That room isn't open." });
    expect(await G.openRoom(store, "cy", planned.night.id, "abcde", start - 30 * 60_000, alive)).toEqual({ ok: true, room: "ABCDE" });
    expect(await G.openRoom(store, "ann", planned.night.id, "FGHIJ", start, alive)).toEqual({ ok: true, room: "ABCDE" });
    const v = await G.view(store, "ann", gid, start, alive);
    expect(v.ok && v.group.nights[0]!.room).toBe("ABCDE");
    // Next week the old room no longer counts.
    const nextWeek = await G.view(store, "ann", gid, start + 7 * 86_400_000 - 30 * 60_000, alive);
    expect(nextWeek.ok && nextWeek.group.nights[0]!.room).toBeNull();
  });

  it("caps planned nights per group", async () => {
    const { store, gid } = await crew();
    for (let i = 0; i < G.MAX_NIGHTS; i++) await G.planNight(store, ok, "ann", gid, friday);
    expect(await G.planNight(store, ok, "ann", gid, friday)).toMatchObject({ ok: false });
  });

  it("lets any member add one of their friends, and lists only friends who aren't in yet", async () => {
    const { store, gid } = await crew();
    const friends = [{ id: "f1", userId: "dee", name: "Dee" }, { id: "f2", userId: "cy", name: "Cy" }];
    expect(await G.addable(store, "bob", gid, friends)).toEqual({ ok: true, friends: [{ id: "f1", name: "Dee" }] });
    expect(await G.addable(store, "eve", gid, friends)).toMatchObject({ ok: false, status: 404 });
    expect(await G.addFriend(store, "bob", gid, null)).toMatchObject({ ok: false, status: 404 });
    expect(await G.addFriend(store, "eve", gid, friends[0]!)).toMatchObject({ ok: false, status: 404 });
    expect(await G.addFriend(store, "bob", gid, friends[0]!)).toEqual({ ok: true });
    const v = await G.view(store, "dee", gid, NOW, none);
    expect(v.ok && v.group.members.find((m) => m.me)?.owner).toBe(false);
    expect(await G.addFriend(store, "bob", gid, friends[0]!)).toEqual({ ok: true }); // already in is fine
  });
});
