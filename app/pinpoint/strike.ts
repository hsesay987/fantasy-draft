// Pinpoint's airstrike, the parts with no drawing in them: where each guess lands, when, and what the radio says.
import { MAX_GUESSES, type Hint } from "./engine";
import type { Column } from "./data";

/** The scene's own pixels: a 200 × 264 picture with the target in the middle of the field and a radar below it. */
export const SCENE = { w: 200, h: 264, ground: 136, target: 100, radarX: 144, radarY: 213, radarR: 38 } as const;
/** Milliseconds into a strike: the ship sets off, drops, the bomb lands, and the dust settles. */
export const STRIKE = { fly: 350, drop: 1450, hit: 2250, end: 3500 } as const;

export type Shot = Pick<Hint, "closeness" | "correct">;
export type Spot = { x: number; bx: number; by: number };
export type Heat = "hot" | "warm" | "cold";

export const heatOf = (h: Shot): Heat => (h.correct || h.closeness >= 80 ? "hot" : h.closeness >= 50 ? "warm" : "cold");

/** Angles on the radar, spread so eight faces stay apart. Even guesses fall left of the target, odd ones right. */
const ANGLES = [0.3, -0.1, -0.5, 0.7, 1.1, -0.85, -1.25, 1.4] as const;

/** Where a guess lands on the field (x) and on the radar (bx, by). Both are further from the target the further off it is. */
export function spot(shot: Shot, n: number): Spot {
  const { target, radarX, radarY, radarR } = SCENE;
  if (shot.correct) return { x: target, bx: radarX, by: radarY };
  const side = n % 2 ? 1 : -1, miss = (100 - shot.closeness) / 100, a = ANGLES[n % ANGLES.length]!, d = radarR * (0.2 + 0.72 * miss);
  return { x: target + side * (16 + miss * 74), bx: radarX + side * Math.cos(a) * d, by: radarY + Math.sin(a) * d };
}

/** How many earlier flags this one has to stand above, so guesses that miss by the same amount all stay readable. */
export function flagLevel(shots: Shot[], n: number): number {
  const level: number[] = [];
  for (let i = 0; i <= n; i++) {
    const taken = level.filter((_, j) => Math.abs(spot(shots[j]!, j).x - spot(shots[i]!, i).x) < 11);
    let l = 0;
    while (taken.includes(l)) l++;
    level.push(l);
  }
  return level[n]!;
}

/** The ship's report on a guess that has landed. */
export function report(h: Hint, columns: Column[]): string {
  if (h.correct) return "Direct hit! That's the one.";
  const labels = (heat: string) => h.cells.filter((c) => c.heat === heat).map((c) => columns.find((k) => k.key === c.key)?.label ?? c.key).slice(0, 2).join(", ");
  const hit = labels("hit"), near = labels("warm");
  return `${h.closeness}% close. ${hit ? `Match: ${hit}.` : near ? `Near: ${near}.` : "Nothing matches."}`;
}

export const isOver = (shots: Shot[]) => shots.some((s) => s.correct) || shots.length >= MAX_GUESSES;
