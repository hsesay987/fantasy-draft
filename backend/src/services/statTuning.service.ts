// Admin-approved stat tuning: the stat tuning view suggests numbers from players' votes, and an admin's approved
// number goes live in every game. Changes are stored (one per thing and stat) and logged; storage is behind StatStore.
import * as R from "./rankings.service";
import { statOfList } from "../shared/topicDraft/rankings";
import { applyStatOverrides, baseStat, checkOverride, type StatOverride } from "../shared/topicDraft/statOverrides";
import { getCatalog } from "../shared/topicDraft/catalogs";

export type ChangeRow = { topicId: string; itemId: string; stat: string; from: number; to: number | null; byId: string | null; createdAt: Date };

export interface StatStore {
  list(): Promise<StatOverride[]>;
  set(o: StatOverride, byId: string): Promise<void>;
  /** Remove a change; false when there was none. */
  clear(topicId: string, itemId: string, stat: string): Promise<boolean>;
  log(c: Omit<ChangeRow, "createdAt">): Promise<void>;
  /** Newest first. */
  changes(take: number): Promise<ChangeRow[]>;
}

type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

/** Put the stored changes into the catalogs. The server does this on start, after each change, and every few minutes. */
export async function refresh(store: StatStore) {
  applyStatOverrides(await store.list());
}

/**
 * The tuning table with what an admin needs to act: the shipped number, whether it was changed, and a suggestion.
 * The suggestion is the number at the thing's players' rank on the stat, among voted things: what would put it there.
 */
export async function tuningView(ranks: R.RankStore, stats: StatStore, slug: string) {
  const t = await R.tuning(ranks, slug);
  if (t.ok === false) return t;
  const topic = t.list.topicId!, key = t.stat.key;
  const changed = new Set((await stats.list()).filter((o) => o.topicId === topic && o.stat === key).map((o) => o.itemId));
  const values = t.rows.filter((r) => r.communityRank != null).map((r) => r.value ?? 0).sort((a, b) => b - a);
  const rows = t.rows.map((r) => ({
    ...r,
    base: baseStat(topic, r.key, key),
    changed: changed.has(r.key),
    suggested: r.gap ? values[r.communityRank! - 1] ?? null : null,
  }));
  return { ...t, rows };
}

async function target(ranks: R.RankStore, slug: string) {
  const l = await ranks.listBySlug(String(slug));
  const stat = l && l.status === "published" ? statOfList(l) : null;
  return l && stat ? { topicId: l.topicId!, stat } : null;
}
async function rowOf(ranks: R.RankStore, stats: StatStore, slug: string, key: string) {
  const v = await tuningView(ranks, stats, slug);
  return v.ok === false ? null : v.rows.find((r) => r.key === key) ?? null;
}

/** An admin sets a thing's stat. It is live at once on this server; other servers pick it up on their next refresh. */
export async function approve(ranks: R.RankStore, stats: StatStore, slug: string, key: unknown, value: unknown, adminId: string) {
  const t = await target(ranks, slug);
  if (!t) return fail(404, "That isn't a stat ranking.");
  const itemId = String(key ?? "");
  const checked = checkOverride(t.topicId, itemId, t.stat, value);
  if (checked.ok === false) return fail(400, checked.error);
  const from = getCatalog(t.topicId).find((i) => i.id === itemId)!.stats[t.stat]!;
  await stats.set({ topicId: t.topicId, itemId, stat: t.stat, value: checked.value }, adminId);
  await stats.log({ topicId: t.topicId, itemId, stat: t.stat, from, to: checked.value, byId: adminId });
  await refresh(stats);
  return { ok: true as const, row: await rowOf(ranks, stats, slug, itemId) };
}

/** Put a thing's stat back to the number it shipped with. */
export async function undo(ranks: R.RankStore, stats: StatStore, slug: string, key: unknown, adminId: string) {
  const t = await target(ranks, slug);
  if (!t) return fail(404, "That isn't a stat ranking.");
  const itemId = String(key ?? "");
  const from = getCatalog(t.topicId).find((i) => i.id === itemId)?.stats[t.stat];
  if (from == null || !(await stats.clear(t.topicId, itemId, t.stat))) return fail(404, "That stat hasn't been changed.");
  await stats.log({ topicId: t.topicId, itemId, stat: t.stat, from, to: null, byId: adminId });
  await refresh(stats);
  return { ok: true as const, row: await rowOf(ranks, stats, slug, itemId) };
}

/** The record of every change, newest first, with each thing's name and shipped number. `to: null` means it was put back to `base`. */
export async function history(stats: StatStore, take = 200) {
  return {
    ok: true as const,
    changes: (await stats.changes(take)).map((c) => ({ ...c, createdAt: c.createdAt.toISOString(), name: getCatalog(c.topicId).find((i) => i.id === c.itemId)?.name ?? c.itemId, base: baseStat(c.topicId, c.itemId, c.stat) })),
  };
}

/** Every live change, for the browser to apply to games it runs itself. */
export async function publicList(stats: StatStore) {
  return { ok: true as const, overrides: await stats.list() };
}

/** The store's contract, in memory, for tests. */
export function memoryStatStore(): StatStore {
  const live = new Map<string, StatOverride>();
  const logs: ChangeRow[] = [];
  const k = (o: { topicId: string; itemId: string; stat: string }) => `${o.topicId}|${o.itemId}|${o.stat}`;
  let n = 0;
  const store: StatStore = {
    list: async () => [...live.values()].map((o) => ({ ...o })),
    set: async (o: StatOverride) => { live.set(k(o), { topicId: o.topicId, itemId: o.itemId, stat: o.stat, value: o.value }); },
    clear: async (topicId: string, itemId: string, stat: string) => live.delete(k({ topicId, itemId, stat })),
    log: async (c: Omit<ChangeRow, "createdAt">) => { logs.push({ ...c, createdAt: new Date(++n) }); },
    changes: async (take: number) => [...logs].reverse().slice(0, take),
  };
  return store;
}
