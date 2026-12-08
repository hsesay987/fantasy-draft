// Friend groups and their game nights. Members join with an invite link; any member plans a night (they host it),
// says if they're coming, and opens the night's room when it's time. Signed-in accounts only.
// Other members are shown by username, never by account id: `key` is a per-group stand-in used to remove someone.
import crypto from "crypto";
import { DECK_FORMATS, checkNight, isRoomTime, nextStart, type NightInput, type Repeat } from "../shared/topicDraft/gameNights";
import type { Moderation } from "../lib/moderation";
import { PERIODS, PERIOD_MS, buildBoard, lastWeek, type BoardDaily, type BoardStat, type Period } from "./squadBoard";

export type GroupRow = { id: string; name: string; inviteCode: string; createdAt: Date; roomCode?: string | null; roomOpenedAt?: Date | null };
export type MemberRow = { groupId: string; userId: string; role: "owner" | "member"; joinedAt: Date; username: string | null };
export type NightRow = NightInput & { id: string; groupId: string; hostId: string; deckSlug: string | null; format: string | null; roomCode: string | null; roomOpenedAt: Date | null };
export type RsvpRow = { nightId: string; userId: string; answer: Answer; forStart: Date };
export type DeckInfo = { slug: string; title: string; kind: string; status: string; authorId: string };
export type Answer = "yes" | "maybe" | "no";

export type GroupStore = {
  groupsOf(userId: string): Promise<{ group: GroupRow; role: MemberRow["role"]; members: number }[]>;
  group(id: string): Promise<GroupRow | null>;
  byInvite(code: string): Promise<GroupRow | null>;
  members(groupId: string): Promise<MemberRow[]>;
  createGroup(name: string, inviteCode: string, ownerId: string): Promise<GroupRow>;
  addMember(groupId: string, userId: string, role: MemberRow["role"]): Promise<void>;
  removeMember(groupId: string, userId: string): Promise<void>;
  setRole(groupId: string, userId: string, role: MemberRow["role"]): Promise<void>;
  updateGroup(id: string, patch: { name?: string; inviteCode?: string; roomCode?: string | null; roomOpenedAt?: Date | null }): Promise<void>;
  deleteGroup(id: string): Promise<void>;
  nights(groupId: string): Promise<NightRow[]>;
  night(id: string): Promise<NightRow | null>;
  createNight(n: Omit<NightRow, "id" | "roomCode" | "roomOpenedAt">): Promise<NightRow>;
  updateNight(id: string, patch: Partial<Omit<NightRow, "id" | "groupId">>): Promise<void>;
  deleteNight(id: string): Promise<void>;
  rsvps(nightIds: string[]): Promise<RsvpRow[]>;
  setRsvp(r: RsvpRow): Promise<void>;
  deck(slug: string): Promise<DeckInfo | null>;
  /** Finished games of these accounts since `since` (all when null), newest first, capped. */
  stats(userIds: string[], since: Date | null): Promise<BoardStat[]>;
  /** Daily puzzle results of these accounts on these UTC days. */
  dailies(userIds: string[], days: string[]): Promise<BoardDaily[]>;
};
type Mod = (t: unknown[]) => Promise<Moderation>;
export type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

export const NAME_MAX = 40;
export const MAX_GROUPS = 20;
export const MAX_MEMBERS = 50;
export const MAX_NIGHTS = 10;
const ANSWERS: Answer[] = ["yes", "maybe", "no"];

const squash = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const newCode = () => crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 8);
export const memberKey = (groupId: string, userId: string) => crypto.createHash("sha256").update(`member:${groupId}:${userId}`).digest("hex").slice(0, 12);
const nameOf = (m: MemberRow | undefined) => m?.username ?? "Player";

async function membership(store: GroupStore, userId: string, groupId: string) {
  const group = await store.group(groupId);
  if (!group) return null;
  const members = await store.members(groupId);
  const me = members.find((m) => m.userId === userId);
  return me ? { group, members, me } : null;
}
const NOT_FOUND = fail(404, "That group doesn't exist, or you're not in it.");

export async function listMine(store: GroupStore, userId: string) {
  const rows = await store.groupsOf(userId);
  return { ok: true as const, groups: rows.map((r) => ({ id: r.group.id, name: r.group.name, owner: r.role === "owner", members: r.members })) };
}

export async function create(store: GroupStore, moderate: Mod, userId: string, rawName: unknown) {
  const name = squash(rawName, NAME_MAX);
  if (!name) return fail(400, "Give the group a name.");
  if ((await store.groupsOf(userId)).length >= MAX_GROUPS) return fail(400, `You're in ${MAX_GROUPS} groups already. Leave one first.`);
  const mod = await moderate([name]);
  if (!mod.ok) return fail(400, mod.reason ?? "Pick another name.");
  const group = await store.createGroup(name, newCode(), userId);
  return { ok: true as const, group: { id: group.id, name: group.name } };
}

/** What the invite link shows before joining: the group's name and size. */
export async function preview(store: GroupStore, code: string) {
  const group = await store.byInvite(String(code));
  if (!group) return fail(404, "That invite link doesn't work any more. Ask for a new one.");
  return { ok: true as const, group: { id: group.id, name: group.name, members: (await store.members(group.id)).length } };
}

export async function join(store: GroupStore, userId: string, code: string) {
  const group = await store.byInvite(String(code));
  if (!group) return fail(404, "That invite link doesn't work any more. Ask for a new one.");
  const members = await store.members(group.id);
  if (members.some((m) => m.userId === userId)) return { ok: true as const, group: { id: group.id } };
  if (members.length >= MAX_MEMBERS) return fail(400, `This group is full (${MAX_MEMBERS} people).`);
  if ((await store.groupsOf(userId)).length >= MAX_GROUPS) return fail(400, `You're in ${MAX_GROUPS} groups already. Leave one first.`);
  await store.addMember(group.id, userId, members.length ? "member" : "owner");
  return { ok: true as const, group: { id: group.id } };
}

/** A group as one of its members sees it, with each night's next date, who's coming, and its room if open. */
export async function view(store: GroupStore, userId: string, groupId: string, now: number, roomAlive: (code: string) => boolean) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  const { group, members, me } = m;
  const owner = me.role === "owner";
  const byId = new Map(members.map((x) => [x.userId, x]));
  const rows = await store.nights(groupId);
  const live = rows.map((n) => ({ n, next: nextStart(n, now) })).filter((x) => x.next);
  const answers = await store.rsvps(live.map((x) => x.n.id));
  const nights = await Promise.all(live.sort((a, b) => a.next!.getTime() - b.next!.getTime()).map(async ({ n, next }) => {
    const mine = answers.filter((a) => a.nightId === n.id && a.forStart.getTime() === next!.getTime() && byId.has(a.userId));
    const who = (ans: Answer) => mine.filter((a) => a.answer === ans).map((a) => nameOf(byId.get(a.userId)));
    const deck = n.deckSlug ? await store.deck(n.deckSlug) : null;
    // The room counts for this night only if it was opened in this night's window and is still running.
    const room = n.roomCode && n.roomOpenedAt && n.roomOpenedAt.getTime() >= next!.getTime() - 60 * 60 * 1000 && roomAlive(n.roomCode) ? n.roomCode : null;
    return {
      id: n.id, title: n.title, date: n.date, time: n.time, timeZone: n.timeZone, repeat: n.repeat as Repeat, note: n.note,
      host: { name: byId.has(n.hostId) ? nameOf(byId.get(n.hostId)) : "A former member", me: n.hostId === userId },
      next: next!.toISOString(), roomTime: isRoomTime(next, now), room,
      deck: deck && n.format && (deck.status === "published" || deck.status === "draft") ? { slug: deck.slug, title: deck.title, format: n.format, unpublished: deck.status !== "published" } : null,
      going: { yes: who("yes"), maybe: who("maybe"), no: who("no"), mine: mine.find((a) => a.userId === userId)?.answer ?? null },
      canEdit: n.hostId === userId || owner,
    };
  }));
  return {
    ok: true as const,
    group: {
      id: group.id, name: group.name, inviteCode: group.inviteCode, owner,
      room: group.roomCode && roomAlive(group.roomCode) ? group.roomCode : null,
      members: members.slice().sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime()).map((x) => ({ key: memberKey(groupId, x.userId), name: nameOf(x), owner: x.role === "owner", me: x.userId === userId })),
      nights,
    },
  };
}

async function asOwner(store: GroupStore, userId: string, groupId: string) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  if (m.me.role !== "owner") return fail(403, "Only the group's owner can do that.");
  return { ok: true as const, ...m };
}

export async function rename(store: GroupStore, moderate: Mod, userId: string, groupId: string, rawName: unknown) {
  const o = await asOwner(store, userId, groupId);
  if (!o.ok) return o;
  const name = squash(rawName, NAME_MAX);
  if (!name) return fail(400, "Give the group a name.");
  const mod = await moderate([name]);
  if (!mod.ok) return fail(400, mod.reason ?? "Pick another name.");
  await store.updateGroup(groupId, { name });
  return { ok: true as const };
}

/** A new invite link. The old one stops working. */
export async function newInvite(store: GroupStore, userId: string, groupId: string) {
  const o = await asOwner(store, userId, groupId);
  if (!o.ok) return o;
  const inviteCode = newCode();
  await store.updateGroup(groupId, { inviteCode });
  return { ok: true as const, inviteCode };
}

export async function removeMember(store: GroupStore, userId: string, groupId: string, key: unknown) {
  const o = await asOwner(store, userId, groupId);
  if (!o.ok) return o;
  const target = o.members.find((x) => memberKey(groupId, x.userId) === key);
  if (!target) return fail(404, "That person isn't in the group.");
  if (target.userId === userId) return fail(400, "To leave your own group, use Leave.");
  await store.removeMember(groupId, target.userId);
  return { ok: true as const };
}

export type Friend = { id: string; userId: string; name: string };

/** Your friends who aren't in this squad yet, so any member can add them. */
export async function addable(store: GroupStore, userId: string, groupId: string, friends: Friend[]) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  const inside = new Set(m.members.map((x) => x.userId));
  return { ok: true as const, friends: friends.filter((f) => !inside.has(f.userId)).map((f) => ({ id: f.id, name: f.name })) };
}

/** Any member adds one of their friends to the squad, without an invite link. */
export async function addFriend(store: GroupStore, userId: string, groupId: string, friend: Friend | null) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  if (!friend) return fail(404, "That person isn't on your friends list.");
  if (m.members.some((x) => x.userId === friend.userId)) return { ok: true as const };
  if (m.members.length >= MAX_MEMBERS) return fail(400, `This group is full (${MAX_MEMBERS} people).`);
  if ((await store.groupsOf(friend.userId)).length >= MAX_GROUPS) return fail(400, `${friend.name} is in ${MAX_GROUPS} groups already.`);
  await store.addMember(groupId, friend.userId, "member");
  return { ok: true as const };
}

/** Leave a group. An owner's group passes to the member who joined first; the last one out deletes it. */
export async function leave(store: GroupStore, userId: string, groupId: string) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  const rest = m.members.filter((x) => x.userId !== userId).sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  if (!rest.length) {
    await store.deleteGroup(groupId);
    return { ok: true as const };
  }
  await store.removeMember(groupId, userId);
  if (m.me.role === "owner" && !rest.some((x) => x.role === "owner")) await store.setRole(groupId, rest[0]!.userId, "owner");
  return { ok: true as const };
}

export async function deleteGroup(store: GroupStore, userId: string, groupId: string) {
  const o = await asOwner(store, userId, groupId);
  if (!o.ok) return o;
  await store.deleteGroup(groupId);
  return { ok: true as const };
}

/** The prepared deck, if any: the host's own deck (published or not) or any published one, played as a game that fits it. */
async function checkDeck(store: GroupStore, hostId: string, raw: Record<string, unknown>): Promise<{ ok: true; deckSlug: string | null; format: string | null } | Fail> {
  const slug = raw.deckSlug ? String(raw.deckSlug) : "";
  if (!slug) return { ok: true, deckSlug: null, format: null };
  const deck = await store.deck(slug);
  const usable = deck && (deck.status === "published" || (deck.status === "draft" && deck.authorId === hostId));
  if (!deck || !usable) return fail(400, "That deck can't be played. Pick one of yours or a published one.");
  const formats = DECK_FORMATS[deck.kind] ?? [];
  const format = String(raw.format ?? formats[0] ?? "");
  if (!formats.includes(format)) return fail(400, "That deck doesn't play in a room game.");
  return { ok: true, deckSlug: deck.slug, format };
}

export async function planNight(store: GroupStore, moderate: Mod, userId: string, groupId: string, raw: unknown) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  const checked = checkNight(raw);
  if (checked.ok === false) return fail(400, checked.error);
  if ((await store.nights(groupId)).filter((n) => nextStart(n, Date.now())).length >= MAX_NIGHTS) return fail(400, `A group can plan up to ${MAX_NIGHTS} nights. Cancel one first.`);
  const deck = await checkDeck(store, userId, (raw ?? {}) as Record<string, unknown>);
  if (!deck.ok) return deck;
  const mod = await moderate([checked.data.title, checked.data.note]);
  if (!mod.ok) return fail(400, mod.reason ?? "Change the title or note.");
  const n = await store.createNight({ ...checked.data, groupId, hostId: userId, deckSlug: deck.deckSlug, format: deck.format });
  return { ok: true as const, night: { id: n.id } };
}

async function nightFor(store: GroupStore, userId: string, nightId: string) {
  const night = await store.night(nightId);
  if (!night) return null;
  const m = await membership(store, userId, night.groupId);
  return m ? { night, ...m } : null;
}
const NO_NIGHT = fail(404, "That game night doesn't exist, or you're not in its group.");

export async function editNight(store: GroupStore, moderate: Mod, userId: string, nightId: string, raw: unknown) {
  const f = await nightFor(store, userId, nightId);
  if (!f) return NO_NIGHT;
  if (f.night.hostId !== userId && f.me.role !== "owner") return fail(403, "Only the host or the group's owner can change this night.");
  const checked = checkNight(raw);
  if (checked.ok === false) return fail(400, checked.error);
  const deck = await checkDeck(store, f.night.hostId, (raw ?? {}) as Record<string, unknown>);
  if (!deck.ok) return deck;
  const mod = await moderate([checked.data.title, checked.data.note]);
  if (!mod.ok) return fail(400, mod.reason ?? "Change the title or note.");
  await store.updateNight(nightId, { ...checked.data, deckSlug: deck.deckSlug, format: deck.format });
  return { ok: true as const };
}

export async function cancelNight(store: GroupStore, userId: string, nightId: string) {
  const f = await nightFor(store, userId, nightId);
  if (!f) return NO_NIGHT;
  if (f.night.hostId !== userId && f.me.role !== "owner") return fail(403, "Only the host or the group's owner can cancel this night.");
  await store.deleteNight(nightId);
  return { ok: true as const };
}

/** Coming, maybe or not, for the night's next date. A repeating night asks again each time. */
export async function rsvp(store: GroupStore, userId: string, nightId: string, answer: unknown, now: number) {
  const f = await nightFor(store, userId, nightId);
  if (!f) return NO_NIGHT;
  if (!ANSWERS.includes(answer as Answer)) return fail(400, "Say yes, maybe or no.");
  const next = nextStart(f.night, now);
  if (!next) return fail(400, "This night is over.");
  await store.setRsvp({ nightId, userId, answer: answer as Answer, forStart: next });
  return { ok: true as const };
}

/** A member opened the night's room (from an hour before). If another member already did, that room wins. */
export async function openRoom(store: GroupStore, userId: string, nightId: string, code: unknown, now: number, roomAlive: (code: string) => boolean) {
  const f = await nightFor(store, userId, nightId);
  if (!f) return NO_NIGHT;
  const next = nextStart(f.night, now);
  if (!isRoomTime(next, now)) return fail(400, "The room opens an hour before the night starts.");
  const open = f.night.roomCode && f.night.roomOpenedAt && f.night.roomOpenedAt.getTime() >= next!.getTime() - 60 * 60 * 1000 && roomAlive(f.night.roomCode);
  if (open) return { ok: true as const, room: f.night.roomCode! };
  const room = String(code ?? "").toUpperCase();
  if (!roomAlive(room)) return fail(400, "That room isn't open.");
  await store.updateNight(nightId, { roomCode: room, roomOpenedAt: new Date(now) });
  return { ok: true as const, room };
}

/** "Start a room" for the squad: any member opens a room and everyone sees it. A room that's still running wins. */
export async function openGroupRoom(store: GroupStore, userId: string, groupId: string, code: unknown, now: number, roomAlive: (code: string) => boolean) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  if (m.group.roomCode && roomAlive(m.group.roomCode)) return { ok: true as const, room: m.group.roomCode };
  const room = String(code ?? "").toUpperCase();
  if (!roomAlive(room)) return fail(400, "That room isn't open.");
  await store.updateGroup(groupId, { roomCode: room, roomOpenedAt: new Date(now) });
  return { ok: true as const, room };
}

/** The squad's leaderboards for a period: dailies (today and this week), each game, each topic, and your rank in each game. */
export async function board(store: GroupStore, userId: string, groupId: string, rawPeriod: unknown, now: number) {
  const m = await membership(store, userId, groupId);
  if (!m) return NOT_FOUND;
  const period: Period = PERIODS.includes(rawPeriod as Period) ? (rawPeriod as Period) : "month";
  const ids = m.members.map((x) => x.userId);
  const since = PERIOD_MS[period];
  const [stats, dailies] = await Promise.all([store.stats(ids, since == null ? null : new Date(now - since)), store.dailies(ids, lastWeek(now))]);
  const members = m.members.map((x) => ({ userId: x.userId, name: nameOf(x) }));
  return { ok: true as const, board: buildBoard(members, userId, stats, dailies, period, now) };
}
