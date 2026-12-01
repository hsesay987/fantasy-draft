// Top Rung's ladder: twelve rungs, harder every three, with safe ledges after rungs 4 and 8. The rules both the solo
// climb and party rooms play by: what each rung pays, which tier a rung draws from, and the maths behind the Crowd
// Poll and Cut Two lifelines. Everything random comes from the seed passed in.
import { next, shuffle } from "../rng";
import { TIERS, type TierQuestion } from "../trivia/tiers";

export const RUNGS = 12;
export const LADDER = [100, 200, 300, 500, 800, 1200, 1800, 2500, 3500, 5000, 7500, 10000];
export const LEDGES = [4, 8];
export const PER_TIER = 3;

export type Lifeline = "cut" | "poll" | "swap";

/** 0-based index into a category's clues: rungs 1-3 are 0, 4-6 are 1, 7-9 are 2, 10-12 are 3. */
export const tierOf = (rung: number): number => Math.max(0, Math.min(TIERS - 1, Math.floor((rung - 1) / PER_TIER)));

/** What clearing `cleared` rungs pays. */
export const pointsAt = (cleared: number): number => (cleared > 0 ? LADDER[cleared - 1]! : 0);
/** What a fall keeps after clearing `cleared` rungs: the pay of the last ledge reached. */
export const ledgePoints = (cleared: number): number => pointsAt(Math.max(0, ...LEDGES.filter((l) => l <= cleared)));

/** Shares of 100 that add up exactly: round down, then hand the leftovers to the largest remainders. */
export function toPercents(weights: [string, number][]): Record<string, number> {
  const total = weights.reduce((n, [, w]) => n + w, 0);
  const raw = weights.map(([o, w]) => ({ o, exact: (w / total) * 100, n: Math.floor((w / total) * 100) }));
  let left = 100 - raw.reduce((n, r) => n + r.n, 0);
  for (const r of [...raw].sort((a, b) => b.exact - b.n - (a.exact - a.n))) if (left-- > 0) r.n++;
  return Object.fromEntries(raw.map((r) => [r.o, r.n]));
}

/** The crowd's lean to the right answer on rung 1 and rung 12, give or take the wobble. */
const LEAN_LOW = 0.72, LEAN_HIGH = 0.3, LEAN_WOBBLE = 0.08;

/** Crowd Poll's percentages for `q` asked on `rung`, counting only options not in `hidden`. */
export function soloPoll(q: TierQuestion, rung: number, hidden: string[], seed: number): Record<string, number> {
  let s = seed;
  const draw = () => { const [r, ns] = next(s); s = ns; return r; };
  const lean = LEAN_LOW - (LEAN_LOW - LEAN_HIGH) * ((rung - 1) / (RUNGS - 1)) + (draw() - 0.5) * 2 * LEAN_WOBBLE;
  const wrong = q.options.filter((o) => o !== q.answer).map((o) => [o, 0.25 + draw()] as [string, number]);
  const spread = wrong.reduce((n, [, w]) => n + w, 0);
  // The crowd is asked about all four, and only what is still on screen is counted, so a cut sharpens its lean.
  const shares = [[q.answer, lean] as [string, number], ...wrong.map(([o, w]) => [o, ((1 - lean) * w) / spread] as [string, number])];
  return toPercents(shares.filter(([o]) => !hidden.includes(o)));
}

/** Cut Two: the two wrong options of `q` to hide. */
export function cutTwoOf(q: TierQuestion, seed: number): string[] {
  const [wrong] = shuffle(q.options.filter((o) => o !== q.answer), seed);
  return wrong.slice(0, 2);
}
