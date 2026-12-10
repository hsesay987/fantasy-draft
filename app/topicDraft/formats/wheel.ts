// The spin wheel for Spin Draft: instead of a few random items, each turn lands on a slice of the pool
// ("1990s · Chicago Bulls", "Adventure Time") and the player picks from what fits. Pure and serializable.
import { next, shuffle } from "../rng";
import type { Item } from "../types";

export type SpinKey = "era" | "team" | "show" | "position";
export const SPIN_KEYS: SpinKey[] = ["era", "team", "show", "position"];
export type Landing = Partial<Record<SpinKey, string>>;

/** A respin count that never runs out. */
export const UNLIMITED = 99;
/** Most a landing offers, so a big slice still fits on a phone. */
export const MAX_OFFER = 12;
const NOW = 2026;

function decadesIn(from: number, to: number): string[] {
  const out: string[] = [];
  for (let d = Math.floor(from / 10) * 10; d <= to; d += 10) out.push(`${d}s`);
  return out;
}

const uniq = <T>(xs: T[]) => [...new Set(xs)];

/** The values an item has for one spin key. Empty when the catalog doesn't know. */
export function valuesOf(i: Item, k: SpinKey): string[] {
  const f = i.facts;
  if (k === "show") return [i.universe];
  if (k === "position") return f?.pos ? [f.pos] : [];
  if (k === "team") return f?.stints ? uniq(f.stints.map((s) => s.team)) : f?.teams ?? (f?.team ? [f.team] : []);
  if (f?.stints?.length) return uniq(f.stints.flatMap((s) => decadesIn(s.from, s.to)));
  if (f?.from != null) return decadesIn(f.from, f.to ?? NOW);
  return i.tags.filter((t) => /^\d{4}s$/.test(t));
}

/** Era and team together: from real stints when the catalog has them, otherwise any team in any active decade. */
function eraTeamPairs(i: Item): [string, string][] {
  const stints = i.facts?.stints;
  if (stints?.length) return uniq(stints.flatMap((s) => decadesIn(s.from, s.to).map((d) => `${d}|${s.team}`))).map((x) => x.split("|") as [string, string]);
  return valuesOf(i, "era").flatMap((d) => valuesOf(i, "team").map((t) => [d, t] as [string, string]));
}

/** Every landing one item could be offered under. */
function landingsOfItem(i: Item, on: SpinKey[]): Landing[] {
  let out: Landing[] = [{}];
  const both = on.includes("era") && on.includes("team");
  if (both) out = eraTeamPairs(i).map(([era, team]) => ({ era, team }));
  for (const k of on) {
    if (both && (k === "era" || k === "team")) continue;
    const vals = valuesOf(i, k);
    out = out.flatMap((l) => vals.map((v) => ({ ...l, [k]: v })));
  }
  return out;
}

export const landingKey = (l: Landing, on: SpinKey[]) => on.map((k) => l[k] ?? "").join("|");

export function fits(i: Item, l: Landing, on: SpinKey[]): boolean {
  const key = landingKey(l, on);
  return landingsOfItem(i, on).some((x) => landingKey(x, on) === key);
}

/** Keys this pool can spin on: at least two values, and nearly every item has one. Sports pools file players under
 * their main team as the universe, so "show" is left out wherever "team" exists. */
export function spinKeysFor(pool: Item[]): SpinKey[] {
  if (!pool.length) return [];
  const keys = SPIN_KEYS.filter((k) => {
    const covered = pool.filter((i) => valuesOf(i, k).length > 0).length;
    return covered >= pool.length * 0.8 && new Set(pool.flatMap((i) => valuesOf(i, k))).size >= 2;
  });
  return keys.includes("team") ? keys.filter((k) => k !== "show") : keys;
}

/** Landings with at least `min` of these items, each with its count, in a fixed order. */
export function landings(items: Item[], on: SpinKey[], min = 1): { landing: Landing; count: number }[] {
  const seen = new Map<string, { landing: Landing; count: number }>();
  for (const i of items)
    for (const l of uniq(landingsOfItem(i, on).map((x) => landingKey(x, on)))) {
      const hit = seen.get(l);
      if (hit) hit.count++;
      else seen.set(l, { landing: Object.fromEntries(on.map((k, n) => [k, l.split("|")[n]!])) as Landing, count: 1 });
    }
  return [...seen.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v).filter((v) => v.count >= min);
}

/**
 * Spin a landing that has items. `keep` holds parts of the last landing a respin keeps; `not` is the landing being
 * respun, so a respin always moves. Prefers landings with a real choice (two or more items).
 */
export function spinLanding(items: Item[], on: SpinKey[], seed: number, o: { keep?: Landing; not?: Landing } = {}): [Landing | null, number] {
  const ok = (l: Landing) =>
    Object.entries(o.keep ?? {}).every(([k, v]) => l[k as SpinKey] === v) && (!o.not || landingKey(l, on) !== landingKey(o.not, on));
  const all = landings(items, on).filter((x) => ok(x.landing));
  const choice = all.filter((x) => x.count >= 2);
  const from = choice.length ? choice : all;
  if (!from.length) return [null, seed];
  const [r, s] = next(seed);
  return [from[Math.floor(r * from.length)]!.landing, s];
}

/** The items a landing offers, shuffled and capped. */
export function offerFor(items: Item[], l: Landing, on: SpinKey[], seed: number): [string[], number] {
  const [shuffled, s] = shuffle(items.filter((i) => fits(i, l, on)).map((i) => i.id), seed);
  return [shuffled.slice(0, MAX_OFFER), s];
}

export const KEY_LABEL: Record<SpinKey, string> = { era: "Era", team: "Team", show: "Show", position: "Position" };

/** "1990s · Chicago Bulls". */
export const landingLabel = (l: Landing, on: SpinKey[]) => on.map((k) => l[k]).filter(Boolean).join(" · ");
