// Letter Swap's daily runs in this browser: today's ladder survives a reload, and solved days in a row make a streak.
// No word lists here (the Daily tab loads this file), so a saved run is checked by its shape.
import { isLadder, stepsOf, type SwapRun } from "../topicDraft/swap/run";
import { squares } from "./board";

const key = (day: number) => `toppic:swap:${day}`;

function isRun(v: unknown): v is SwapRun {
  const r = v as Partial<SwapRun> | null;
  if (!r || typeof r !== "object" || typeof r.target !== "string" || typeof r.over !== "boolean" || typeof r.won !== "boolean") return false;
  return isLadder(r.ladder) && r.ladder[0] === r.start && r.won === (r.ladder.at(-1) === r.target) && (r.over || !r.won);
}

export function savedSwap(day: number): SwapRun | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(day)) ?? "null");
    return isRun(v) ? v : null;
  } catch {
    return null;
  }
}
export function saveSwap(day: number, r: SwapRun) {
  try { localStorage.setItem(key(day), JSON.stringify(r)); } catch { /* storage unavailable */ }
}

/** Days solved in a row up to today. Today only adds to it once solved; giving up ends it. */
export function swapStreak(day: number): number {
  const today = savedSwap(day);
  if (today?.over && !today.won) return 0;
  let n = 0;
  for (let d = today?.won ? day : day - 1; d >= 1 && savedSwap(d)?.won; d--) n++;
  return n;
}

export const countSteps = (n: number) => `${n} ${n === 1 ? "step" : "steps"}`;

/** How it went against the best, without a word of the ladder. */
export function shareSwap(r: SwapRun, best: number, title: string): string {
  const line = r.won ? `${squares(stepsOf(r), best)} ${countSteps(stepsOf(r))} · best ${best}` : `⬛ Gave up · best ${best}`;
  return [title, line, "toppic.io/letterswap"].join("\n");
}
