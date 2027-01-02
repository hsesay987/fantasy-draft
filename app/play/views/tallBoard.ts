// Tall Order's pure helpers for the room screens: the phase line and clock, what a reveal shows, and the towers' floors.
import { phaseMs, wordsOf, type RoundPlay, type TallRound, type TallView } from "../../topicDraft/formats/tallorder";

const STEPS = { build: "Hide words", guess: "Guess", reveal: "The reveal" } as const;
export const toPhase = (s: Pick<TallView, "phase" | "round" | "done">) => (s.done ? "Final towers" : `Round ${s.round + 1} · ${STEPS[s.phase]}`);
export const toClock = (s: Pick<TallView, "phase" | "phaseAt" | "done">): { deadline: number; total: number } | null =>
  s.done ? null : { deadline: s.phaseAt + phaseMs(s), total: phaseMs(s) };

export const pairName = (t: string[]) => (t.length > 1 ? `${t.slice(0, -1).join(", ")} & ${t[t.length - 1]}` : t[0] ?? "");

export type RevealRow = RoundPlay & { name: string; stake: number; words: (string | null)[] };
/** Each team's gamble, the most hidden words first; teams whose round didn't count go last. */
export function revealRows(r: TallRound, teams: string[][]): RevealRow[] {
  const words = wordsOf(r.q);
  return r.plays
    .map((p) => ({ ...p, name: pairName(teams[p.team] ?? []), stake: p.hidden.length, words: words.map((w, i) => (p.hidden.includes(i) ? null : w)) }))
    .sort((a, b) => Number(!!a.voided) - Number(!!b.voided) || b.stake - a.stake);
}

export function headline(r: TallRound, teams: string[][]): string {
  const plays = revealRows(r, teams).filter((p) => !p.voided), right = plays.filter((p) => p.right);
  if (r.plays.length === 1) return right.length ? `Got it with ${right[0]!.stake} hidden` : "Not this time";
  if (!right.length) return "Nobody got it";
  const top = right.filter((p) => p.stake === right[0]!.stake);
  if (top.length === 1) return `${top[0]!.name} hid ${top[0]!.stake} and got it`;
  return right.length === plays.length ? "Everyone got it" : `${right.length} teams got it`;
}

/** The right answer with the fewest words showing, the first of them on a tie. */
export function boldest(history: TallRound[]): { round: number; team: number; stake: number; q: string; answer: string } | null {
  let best: ReturnType<typeof boldest> = null;
  history.forEach((r, round) => r.plays.forEach((p) => {
    if (p.right && p.hidden.length > (best?.stake ?? 0)) best = { round, team: p.team, stake: p.hidden.length, q: r.q, answer: r.answer };
  }));
  return best;
}

/** A tower's floors from the ground up, with the ones this reveal added or is knocking off. */
export const floorsOf = (height: number, change: number): ("" | "new" | "lost")[] =>
  Array.from({ length: height + Math.max(0, -change) }, (_, i) => (i >= height ? "lost" : i >= height - change ? "new" : ""));
