// Usernames: unique ignoring case, checked by the name filter, changeable once every 30 days (the first pick is free).
import { checkUsername } from "../shared/topicDraft/username";

export type UsernameRow = { id: string; username: string | null; usernameChangedAt: Date | null };
export interface UsernameStore {
  get(userId: string): Promise<UsernameRow | null>;
  /** Who has this lowercase key, if anyone. */
  ownerOf(key: string): Promise<string | null>;
  /** Save; false when someone else took the key meanwhile. */
  set(userId: string, username: string, key: string, at: Date): Promise<boolean>;
}
type Moderate = (texts: unknown[]) => Promise<{ ok: boolean; reason?: string }>;

const CHANGE_EVERY = 30 * 86_400_000;
const fail = (status: number, error: string) => ({ ok: false as const, status, error });

async function vet(moderate: Moderate, raw: unknown) {
  const c = checkUsername(raw);
  if (c.ok === false) return c;
  const m = await moderate([c.value]);
  return m.ok ? c : { ok: false as const, error: m.reason || "That name isn't allowed." };
}

/** For the name box as someone types: free or not, and why not. */
export async function available(store: UsernameStore, moderate: Moderate, raw: unknown, userId?: string) {
  const c = await vet(moderate, raw);
  if (c.ok === false) return { ok: true as const, free: false, reason: c.error };
  const owner = await store.ownerOf(c.key);
  return owner && owner !== userId ? { ok: true as const, free: false, reason: "That name is taken." } : { ok: true as const, free: true };
}

export async function setUsername(store: UsernameStore, moderate: Moderate, userId: string, raw: unknown, now = new Date()) {
  const c = await vet(moderate, raw);
  if (c.ok === false) return fail(400, c.error);
  const me = await store.get(userId);
  if (!me) return fail(404, "Account not found.");
  const owner = await store.ownerOf(c.key);
  if (owner && owner !== userId) return fail(409, "That name is taken.");
  const sameName = me.username?.toLowerCase() === c.key;
  if (me.username && !sameName && me.usernameChangedAt && now.getTime() - me.usernameChangedAt.getTime() < CHANGE_EVERY) {
    const when = new Date(me.usernameChangedAt.getTime() + CHANGE_EVERY);
    return fail(429, `You can change your username again on ${when.toDateString()}.`);
  }
  // A new case of the same name doesn't restart the 30 days.
  if (!(await store.set(userId, c.value, c.key, sameName && me.usernameChangedAt ? me.usernameChangedAt : now))) return fail(409, "That name is taken.");
  return { ok: true as const, username: c.value };
}

export function memoryUsernameStore(seed: UsernameRow[]): UsernameStore {
  const rows = seed.map((r) => ({ ...r }));
  return {
    get: async (id) => { const r = rows.find((x) => x.id === id); return r ? { ...r } : null; },
    ownerOf: async (key) => rows.find((r) => r.username?.toLowerCase() === key)?.id ?? null,
    set: async (id, username, key, at) => {
      if (rows.some((r) => r.id !== id && r.username?.toLowerCase() === key)) return false;
      Object.assign(rows.find((r) => r.id === id)!, { username, usernameChangedAt: at });
      return true;
    },
  };
}
