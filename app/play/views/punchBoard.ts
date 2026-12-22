// Punch Line's pure helpers for the room screens: the phase line and clock, and what a reveal shows.
import { phaseMs, VOTE_POINTS, TOP_BONUS, type PunchRound, type PunchView } from "../../topicDraft/formats/punchline";
import { own } from "../../topicDraft/party/own";

export const step = (s: Pick<PunchView, "phase" | "cards" | "round">): string =>
  s.phase === "write" ? "Write your answer" : s.phase === "reveal" ? "The results" : s.cards[s.round]?.kind === "who" ? "Name someone" : "Vote for the funniest";

export const plPhase = (s: Pick<PunchView, "round" | "total" | "phase" | "done" | "cards">) =>
  s.done ? "Final scores" : `Round ${s.round + 1} of ${s.total} · ${step(s)}`;

export const plClock = (s: Pick<PunchView, "phase" | "phaseAt" | "done" | "cards" | "round">): { deadline: number; total: number } | null =>
  s.done ? null : { deadline: s.phaseAt + phaseMs(s), total: phaseMs(s) };

/** How many votes each name got. */
export function tally(votes: Record<string, string>): Map<string, number> {
  const t = new Map<string, number>();
  for (const v of Object.values(votes)) t.set(v, (t.get(v) ?? 0) + 1);
  return t;
}

export type RevealRow = { author: string; text: string; votes: number; gained: number; top: boolean; struck: boolean };

/** An answer card's results: every answer with its author and votes, most votes first, struck ones last. */
export function answerRows(r: PunchRound): RevealRow[] {
  const t = tally(r.votes);
  return r.order
    .map((a) => ({ author: a, text: own(r.answers, a) ?? "", votes: t.get(a) ?? 0, gained: own(r.gained, a) ?? 0, top: r.top.includes(a), struck: r.struck.includes(a) }))
    .sort((x, y) => Number(x.struck) - Number(y.struck) || y.votes - x.votes);
}

/** The reveal's headline. */
export function headline(r: PunchRound): string {
  if (r.calledOff) return "Not enough answers";
  if (!r.top.length) return "Nobody voted";
  const names = r.top.join(" and ");
  return r.card.kind === "who" ? `The room picked ${names}` : r.top.length > 1 ? `A tie: ${names}` : `${names} wins the round`;
}

export const SCORING = `A vote is ${VOTE_POINTS} point. The most votes earns ${TOP_BONUS} more.`;
