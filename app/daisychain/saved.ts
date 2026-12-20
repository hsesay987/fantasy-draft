// Daisy Chain's daily runs in this browser: today's chain survives a reload, and solved days in a row make a streak.
import { CHAIN_START, linksOf, MAX_LINKS, type ChainRun } from "../topicDraft/chain/rules";

const key = (topic: string, day: number) => `toppic:chain:${topic}:${day}`;

/** Only a run these rules could have produced counts; anything else in storage is no run at all. */
function isRun(v: unknown): v is ChainRun {
  const r = v as Partial<ChainRun> | null;
  if (!r || typeof r !== "object" || typeof r.a !== "string" || typeof r.b !== "string" || typeof r.over !== "boolean" || typeof r.won !== "boolean") return false;
  if (!Array.isArray(r.chain) || !r.chain.every((x) => typeof x === "string") || r.chain[0] !== r.a || r.chain.length > MAX_LINKS + 1) return false;
  return Number.isInteger(r.misses) && r.misses! >= 0 && r.won === (r.chain.at(-1) === r.b) && (r.over || !r.won);
}

export function savedChain(topic: string, day: number): ChainRun | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(topic, day)) ?? "null");
    return isRun(v) ? v : null;
  } catch {
    return null;
  }
}
export function saveChain(topic: string, day: number, r: ChainRun) {
  try { localStorage.setItem(key(topic, day), JSON.stringify(r)); } catch { /* storage unavailable */ }
}

/** Days solved in a row up to today. Today only adds to it once solved; giving up ends it. */
export function chainStreak(topic: string, day: number): number {
  const today = savedChain(topic, day);
  if (today?.over && !today.won) return 0;
  let n = 0;
  for (let d = today?.won ? day : day - 1; d >= 1 && savedChain(topic, d)?.won; d--) n++;
  return n;
}

/** The UTC date of a puzzle number, as results are filed. */
export const dateOf = (day: number) => new Date(CHAIN_START + (day - 1) * 86_400_000).toISOString().slice(0, 10);

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const countLinks = (n: number) => count(n, "link");
export const countMisses = (n: number) => count(n, "miss", "misses");

/** A daisy per link and how it compares with the best. Names nobody, so it spoils nothing. */
export function shareChain(r: ChainRun, best: number, title: string): string {
  const line = r.won ? `${"🌼".repeat(linksOf(r))} ${countLinks(linksOf(r))} · best ${best}` : `🥀 Gave up · best ${best}`;
  return [title, line, countMisses(r.misses), "toppic.io/daisychain"].join("\n");
}
