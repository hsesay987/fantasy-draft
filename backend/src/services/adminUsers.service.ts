// Who runs the site: admins use the admin hub; owners also decide who is an admin or an owner.
// Owners can't change their own role, so there is always at least one owner left. Every change is logged.
// Admins can ban a player (undoable: no sign-in, their published work hidden); owners can also delete one for good.
import { isBanned, markBanned } from "../lib/bans";
export { isBanned };
export type Role = "admin" | "owner";
export type Action = "admin" | "unadmin" | "owner" | "unowner" | "ban" | "unban" | "erase";
export type StaffRow = { id: string; email: string; name: string | null; isAdmin: boolean; isOwner: boolean; bannedAt?: Date | null; banReason?: string | null };
export type AdminChangeRow = { userId: string; byId: string; action: Action; createdAt: Date };

/** One account as the admin hub's user list shows it. */
export type UserRow = StaffRow & { username?: string | null; createdAt: Date; emailVerified: boolean; subscriptionTier: string | null; google: boolean; games: number; lists: number };

export interface AdminStore {
  /** Accounts newest first, matching `q` in name or email when given. */
  users(q: string, skip: number, take: number): Promise<{ users: UserRow[]; total: number }>;
  byId(id: string): Promise<StaffRow | null>;
  byEmail(email: string): Promise<StaffRow | null>;
  staff(): Promise<StaffRow[]>;
  setRoles(id: string, roles: { isAdmin: boolean; isOwner: boolean }): Promise<void>;
  owners(): Promise<number>;
  log(c: Omit<AdminChangeRow, "createdAt">): Promise<void>;
  /** Ban: block the account and hide its published games, decks and lists, remembering which so unban restores them. */
  ban(id: string, reason: string | null): Promise<void>;
  unban(id: string): Promise<void>;
  /** Delete the account and everything it made; payment records stay, unlinked. */
  erase(id: string): Promise<void>;
  changes(take: number): Promise<(AdminChangeRow & { name: string | null; email: string; byName: string | null })[]>;
}

type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });
const ROLES: Role[] = ["admin", "owner"];
const view = (u: StaffRow) => ({ id: u.id, email: u.email, name: u.name, isAdmin: u.isAdmin, isOwner: u.isOwner });

/** Admins and owners, owners first. */
export async function list(store: AdminStore) {
  return { ok: true as const, admins: (await store.staff()).map(view) };
}

async function asOwner(store: AdminStore, actorId: string) {
  const me = await store.byId(actorId);
  return me?.isOwner ? me : null;
}

/** An owner makes an account an admin, or an owner (owners are admins too). */
export async function grant(store: AdminStore, actorId: string, email: unknown, role: unknown) {
  if (!(await asOwner(store, actorId))) return fail(403, "Only owners can change who is an admin.");
  if (!ROLES.includes(role as Role)) return fail(400, "Pick admin or owner.");
  const u = await store.byEmail(String(email ?? "").trim());
  if (!u) return fail(404, "No account has that email. They need to sign up first.");
  if (u.id === actorId) return fail(400, "You can't change your own role.");
  const isOwner = role === "owner" || u.isOwner;
  if (u.isAdmin && u.isOwner === isOwner) return { ok: true as const, admin: view(u) };
  await store.setRoles(u.id, { isAdmin: true, isOwner });
  await store.log({ userId: u.id, byId: actorId, action: role as Action });
  return { ok: true as const, admin: view({ ...u, isAdmin: true, isOwner }) };
}

/** An owner takes a role away: removing admin removes owner too; removing owner leaves them an admin. */
export async function revoke(store: AdminStore, actorId: string, userId: string, role: unknown) {
  if (!(await asOwner(store, actorId))) return fail(403, "Only owners can change who is an admin.");
  if (!ROLES.includes(role as Role)) return fail(400, "Pick admin or owner.");
  if (userId === actorId) return fail(400, "You can't change your own role.");
  const u = await store.byId(userId);
  if (!u) return fail(404, "That account doesn't exist.");
  const next = role === "admin" ? { isAdmin: false, isOwner: false } : { isAdmin: u.isAdmin, isOwner: false };
  if (u.isOwner && !next.isOwner && (await store.owners()) <= 1) return fail(400, "There has to be at least one owner.");
  if (u.isAdmin === next.isAdmin && u.isOwner === next.isOwner) return { ok: true as const, admin: view(u) };
  await store.setRoles(u.id, next);
  await store.log({ userId: u.id, byId: actorId, action: role === "admin" ? "unadmin" : "unowner" });
  return { ok: true as const, admin: view({ ...u, ...next }) };
}

export const PAGE = 50;

/** Every account, newest first, 50 a page, searchable by name or email. Admins only (the route checks). */
export async function users(store: AdminStore, query: { q?: unknown; page?: unknown }) {
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const r = await store.users(String(query.q ?? "").trim().slice(0, 100), (page - 1) * PAGE, PAGE);
  return { ok: true as const, page, pageSize: PAGE, total: r.total, users: r.users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() })) };
}

/** Who an admin may ban or delete: a player who exists, not an admin or owner, and not themselves. */
async function target(store: AdminStore, actorId: string, userId: string) {
  if (userId === actorId) return fail(400, "You can't remove yourself.");
  const u = await store.byId(userId);
  if (!u) return fail(404, "That account doesn't exist.");
  if (u.isAdmin || u.isOwner) return fail(400, "Admins and owners can't be removed here. Take away their role on the Admins page first.");
  return u;
}

/** Any admin bans a player: they can't sign in or use the site signed in, and their published work is hidden. */
export async function ban(store: AdminStore, actorId: string, userId: string, reason: unknown) {
  const u = await target(store, actorId, userId);
  if ("ok" in u) return u;
  if (u.bannedAt) return fail(400, "That account is already banned.");
  await store.ban(u.id, String(reason ?? "").trim().slice(0, 300) || null);
  markBanned(u.id, true);
  await store.log({ userId: u.id, byId: actorId, action: "ban" });
  return { ok: true as const };
}

/** Lift a ban: they can sign in again and the work the ban hid comes back. */
export async function unban(store: AdminStore, actorId: string, userId: string) {
  const u = await store.byId(userId);
  if (!u) return fail(404, "That account doesn't exist.");
  if (!u.bannedAt) return fail(400, "That account isn't banned.");
  await store.unban(u.id);
  markBanned(u.id, false);
  await store.log({ userId: u.id, byId: actorId, action: "unban" });
  return { ok: true as const };
}

/** An owner deletes a player for good, after typing the account's email to confirm. */
export async function erase(store: AdminStore, actorId: string, userId: string, confirm: unknown) {
  if (!(await asOwner(store, actorId))) return fail(403, "Only owners can delete accounts for good.");
  const u = await target(store, actorId, userId);
  if ("ok" in u) return u;
  if (String(confirm ?? "").trim().toLowerCase() !== u.email.toLowerCase()) return fail(400, "Type the account's email to confirm.");
  await store.erase(u.id);
  markBanned(u.id, false);
  await store.log({ userId: u.id, byId: actorId, action: "erase" });
  return { ok: true as const };
}

/** Every role change, newest first. */
export async function history(store: AdminStore, take = 100) {
  return { ok: true as const, changes: (await store.changes(take)).map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })) };
}

/** The store's contract, in memory, for tests. */
export function memoryAdminStore(seed: StaffRow[]): AdminStore {
  let users = seed.map((u) => ({ bannedAt: null as Date | null, banReason: null as string | null, ...u }));
  const logs: AdminChangeRow[] = [];
  let n = 0;
  const find = (id: string) => users.find((u) => u.id === id) ?? null;
  return {
    users: async (q, skip, take) => {
      const hit = users.filter((u) => !q || `${u.name ?? ""} ${u.email}`.toLowerCase().includes(q.toLowerCase())).reverse();
      return { total: hit.length, users: hit.slice(skip, skip + take).map((u, i) => ({ ...u, createdAt: new Date(i), emailVerified: true, subscriptionTier: null, google: false, games: 0, lists: 0 })) };
    },
    byId: async (id) => { const u = find(id); return u && { ...u }; },
    byEmail: async (email) => { const u = users.find((x) => x.email.toLowerCase() === email.toLowerCase()); return u ? { ...u } : null; },
    staff: async () => users.filter((u) => u.isAdmin || u.isOwner).sort((a, b) => Number(b.isOwner) - Number(a.isOwner)).map((u) => ({ ...u })),
    setRoles: async (id, roles) => { Object.assign(find(id)!, roles); },
    ban: async (id, reason) => { Object.assign(find(id)!, { bannedAt: new Date(), banReason: reason }); },
    unban: async (id) => { Object.assign(find(id)!, { bannedAt: null, banReason: null }); },
    erase: async (id) => { users = users.filter((u) => u.id !== id); },
    owners: async () => users.filter((u) => u.isOwner).length,
    log: async (c) => { logs.push({ ...c, createdAt: new Date(++n) }); },
    changes: async (take) => [...logs].reverse().slice(0, take).map((c) => ({ ...c, name: find(c.userId)?.name ?? null, email: find(c.userId)?.email ?? "", byName: find(c.byId)?.name ?? null })),
  };
}
