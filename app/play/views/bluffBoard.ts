// Stat Bluff's pure helpers for the room screens: the phase line and clock, and what a reveal shows.
import { FOOL_POINTS, LAUGH_POINTS, phaseMs, TRUTH, TRUTH_POINTS, truthText, type BluffRound, type BluffView } from "../../topicDraft/formats/bluff";
import { own } from "../../topicDraft/party/own";

export const step = (s: Pick<BluffView, "phase">): string =>
  s.phase === "write" ? "Write a lie" : s.phase === "pick" ? "Find the truth" : "The reveal";

export const sbPhase = (s: Pick<BluffView, "round" | "total" | "phase" | "done" | "final">) =>
  s.done ? "Final scores" : `${s.final ? "Final round, double points" : `Round ${s.round + 1} of ${s.total}`} · ${step(s)}`;

export const sbClock = (s: Pick<BluffView, "phase" | "phaseAt" | "done">): { deadline: number; total: number } | null =>
  s.done ? null : { deadline: s.phaseAt + phaseMs(s), total: phaseMs(s) };

export type RevealRow = { writer: string | null; text: string; fell: string[]; gained: number; struck: boolean; funniest: boolean };

/** Every lie with who wrote it and who fell for it, most fooled first, struck ones after, and the truth last. */
export function revealRows(r: BluffRound): RevealRow[] {
  const fell = (w: string) => Object.entries(r.picks).filter(([, x]) => x === w).map(([p]) => p);
  const lies = r.order.filter((w) => w !== TRUTH)
    .map((w) => ({ writer: w, text: own(r.lies, w) ?? "", fell: fell(w), gained: own(r.gained, w) ?? 0, struck: r.struck.includes(w), funniest: r.funniest.includes(w) }))
    .sort((x, y) => Number(x.struck) - Number(y.struck) || y.fell.length - x.fell.length);
  const truth = { writer: null, text: truthText(r.card), fell: fell(TRUTH), gained: 0, struck: false, funniest: false };
  return r.calledOff ? lies : [...lies, truth];
}

/** The blank filled in with the truth, for the reveal and the results. */
export const filled = (r: BluffRound) => r.card.text.replace("___", truthText(r.card));

/** The reveal's headline. */
export function headline(r: BluffRound): string {
  if (r.calledOff) return "Not enough lies";
  const found = Object.values(r.picks).filter((w) => w === TRUTH).length;
  const picked = Object.keys(r.picks).length;
  if (!picked) return "Nobody picked";
  if (found === picked) return "Nobody was fooled";
  if (!found) return "Everyone was fooled";
  return `${found} of ${picked} found the truth`;
}

export const SCORING = `Finding the truth is ${TRUTH_POINTS} points. Each player your lie fools is ${FOOL_POINTS}. The funniest lie gets ${LAUGH_POINTS} more.`;
