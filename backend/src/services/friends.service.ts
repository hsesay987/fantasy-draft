// Friends: ask a player by username, they accept or decline, and either side can remove the friendship later.
// Players are shown by username; the id the web app acts on is the friendship's id, never an account id.
// Friends get a shared leaderboard (the same one a squad has) and can be added to a squad straight away.
import { PERIODS, PERIOD_MS, buildBoard, lastWeek, type BoardDaily, type BoardStat, type Period } from "./squadBoard";

export type FriendRow = { id: string; fromId: string; toId: string; status: "pending" | "accepted"; createdAt: Date; acceptedAt: Date | null };
export type Player = { id: string; username: string | null };

export type FriendStore = {
  /** A signed-up, not banned player with this lowercase username. */
  byUsername(usernameKey: string): Promise<Player | null>;
  player(id: string): Promise<Player | null>;
  /** Every friendship and request this player is part of, with the other player's username (null when banned). */
  of(userId: string): Promise<(FriendRow & { other: Player })[]>;
  between(a: string, b: string): Promise<FriendRow | null>;
  get(id: string): Promise<FriendRow | null>;
  create(fromId: string, toId: string): Promise<FriendRow>;
  accept(id: string, at: Date): Promise<void>;
  remove(id: string): Promise<void>;
  stats(userIds: string[], since: Date | null): Promise<BoardStat[]>;
  dailies(userIds: string[], days: string[]): Promise<BoardDaily[]>;
};
export type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

export const MAX_FRIENDS = 200;
export const MAX_ASKS = 50;
const NO_PLAYER = fail(404, "No player by that name. Check the spelling.");
const GONE = fail(404, "That request isn't there any more.");

/** Your friends, the requests waiting for you, and the ones you sent. Friends first by name. */
export async function list(store: FriendStore, userId: string) {
  const rows = (await store.of(userId)).filter((r) => r.other.username);
  const item = (r: (typeof rows)[number]) => ({ id: r.id, name: r.other.username! });
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  return {
    ok: true as const,
    friends: rows.filter((r) => r.status === "accepted").map(item).sort(byName),
    incoming: rows.filter((r) => r.status === "pending" && r.toId === userId).map(item),
    outgoing: rows.filter((r) => r.status === "pending" && r.fromId === userId).map(item),
  };
}

/** Ask a player to be friends. If they already asked you, this accepts their request instead. */
export async function ask(store: FriendStore, userId: string, rawName: unknown, now: number) {
  const key = String(rawName ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!key) return fail(400, "Type a username.");
  const other = await store.byUsername(key.slice(0, 40));
  if (!other) return NO_PLAYER;
  if (other.id === userId) return fail(400, "That's you.");
  const name = other.username!;
  const existing = await store.between(userId, other.id);
  if (existing?.status === "accepted") return { ok: true as const, result: "friends" as const, name };
  if (existing && existing.fromId === userId) return { ok: true as const, result: "sent" as const, name };
  const mine = await store.of(userId);
  if (mine.filter((r) => r.status === "accepted").length >= MAX_FRIENDS) return fail(400, `You have ${MAX_FRIENDS} friends already. Remove one first.`);
  if (existing) {
    if ((await store.of(other.id)).filter((r) => r.status === "accepted").length >= MAX_FRIENDS) return fail(400, `${name} has too many friends right now.`);
    await store.accept(existing.id, new Date(now));
    return { ok: true as const, result: "friends" as const, name };
  }
  if (mine.filter((r) => r.status === "pending" && r.fromId === userId).length >= MAX_ASKS)
    return fail(400, `You have ${MAX_ASKS} requests waiting already. Cancel some first.`);
  await store.create(userId, other.id);
  return { ok: true as const, result: "sent" as const, name };
}

export async function accept(store: FriendStore, userId: string, id: string, now: number) {
  const row = await store.get(String(id));
  if (!row || row.toId !== userId) return GONE;
  if (row.status === "accepted") return { ok: true as const };
  if ((await store.of(userId)).filter((r) => r.status === "accepted").length >= MAX_FRIENDS) return fail(400, `You have ${MAX_FRIENDS} friends already. Remove one first.`);
  await store.accept(row.id, new Date(now));
  return { ok: true as const };
}

/** Decline a request, cancel your own, or end a friendship. Either player can. */
export async function remove(store: FriendStore, userId: string, id: string) {
  const row = await store.get(String(id));
  if (!row || (row.fromId !== userId && row.toId !== userId)) return GONE;
  await store.remove(row.id);
  return { ok: true as const };
}

/** Your accepted friends with their account ids, for the server only (adding a friend to a squad). */
export async function accepted(store: FriendStore, userId: string) {
  return (await store.of(userId)).filter((r) => r.status === "accepted" && r.other.username).map((r) => ({ id: r.id, userId: r.other.id, name: r.other.username! }));
}

/** You and your friends on one leaderboard, like a squad's. */
export async function board(store: FriendStore, userId: string, rawPeriod: unknown, now: number) {
  const period: Period = PERIODS.includes(rawPeriod as Period) ? (rawPeriod as Period) : "month";
  const friends = (await store.of(userId)).filter((r) => r.status === "accepted" && r.other.username);
  const me = await store.player(userId);
  const members = [{ userId, name: me?.username ?? "You" }, ...friends.map((r) => ({ userId: r.other.id, name: r.other.username! }))];
  const ids = members.map((m) => m.userId);
  const since = PERIOD_MS[period];
  const [stats, dailies] = await Promise.all([store.stats(ids, since == null ? null : new Date(now - since)), store.dailies(ids, lastWeek(now))]);
  return { ok: true as const, board: buildBoard(members, userId, stats, dailies, period, now) };
}
