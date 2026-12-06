// Stat changes an admin approved on the stat tuning page. The catalogs ship with their numbers; an approved change
// replaces one number on one thing, in place, so every pool that holds the thing (Superheroes, All Fictional…) sees it.
// The server applies them for rooms; the browser fetches and applies them for games it runs itself.
import { getCatalog } from "./catalogs";
import { statDefs } from "./stats";

export type StatOverride = { topicId: string; itemId: string; stat: string; value: number };

/** The shipped number of each thing we changed, so a change can be put back. Keyed `topic|item|stat`. */
const shipped = new Map<string, { topicId: string; itemId: string; stat: string; value: number }>();
const k = (topicId: string, itemId: string, stat: string) => `${topicId}|${itemId}|${stat}`;
const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));
const itemOf = (topicId: string, itemId: string) => getCatalog(topicId).find((i) => i.id === itemId);

/** Make the catalogs show exactly these changes: earlier ones not in the list go back to their shipped number. */
export function applyStatOverrides(list: StatOverride[]) {
  for (const s of shipped.values()) { const it = itemOf(s.topicId, s.itemId); if (it) it.stats[s.stat] = s.value; }
  shipped.clear();
  for (const o of list) {
    const it = itemOf(o.topicId, o.itemId);
    if (!it || typeof it.stats[o.stat] !== "number" || !Number.isFinite(o.value)) continue;
    const key = k(o.topicId, o.itemId, o.stat);
    if (!shipped.has(key)) shipped.set(key, { topicId: o.topicId, itemId: o.itemId, stat: o.stat, value: it.stats[o.stat]! });
    it.stats[o.stat] = clamp(o.value);
  }
}

/** The number a thing shipped with, before any approved change. */
export const baseStat = (topicId: string, itemId: string, stat: string): number | null =>
  shipped.get(k(topicId, itemId, stat))?.value ?? itemOf(topicId, itemId)?.stats[stat] ?? null;

/** Whether an admin may set this stat: an opinion stat the thing has, and a whole number from 0 to 100. */
export function checkOverride(topicId: string, itemId: string, stat: string, value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  const def = statDefs(topicId).find((d) => d.key === stat);
  if (!def || def.method !== "editorial") return { ok: false, error: "Only opinion stats can be changed here." };
  if (typeof itemOf(topicId, itemId)?.stats[stat] !== "number") return { ok: false, error: "That thing isn't in this topic." };
  const n = typeof value === "number" ? value : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 100) return { ok: false, error: "Pick a number from 0 to 100." };
  return { ok: true, value: Math.round(n) };
}
