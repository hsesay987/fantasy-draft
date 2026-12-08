// Top Rung rooms: where everyone stands on the ladder, the phase line and the result, kept pure so they can be tested.
import { ranked, type TRState, type TRView } from "../../topicDraft/formats/toprung";
import { LEDGES, pointsAt, RUNGS } from "../../topicDraft/toprung/ladder";
import { own } from "../../topicDraft/party/own";

export type LadderRow = { rung: number; points: number; ledge: boolean; here: string[] };

/** The highest ledge at or below `cleared` rungs, or the ground. */
const ledgeBelow = (cleared: number) => Math.max(0, ...LEDGES.filter((l) => l <= cleared));

/** The rung `p` stands on: a climber on the current rung, a faller on their ledge, a walker on the last rung cleared. */
export function standingOf(s: TRView, p: string): number {
  const c = own(s.climbers, p);
  if (!c || c.status === "climbing") return s.rung;
  if (c.status === "top") return s.total || RUNGS;
  // Walking or falling happened on the rung of its history entry; a walk on the rung still being asked has none yet.
  const at = s.history.find((h) => (c.status === "fell" ? h.fell : h.walked).includes(p))?.rung ?? s.rung;
  return c.status === "fell" ? ledgeBelow(at - 1) : at - 1;
}

/** The top rung (12, or fewer on a short bank) down to 1, then the ground (rung 0), each with who stands there. */
export function ladderRows(s: TRView): LadderRow[] {
  const at = new Map(s.players.map((p) => [p, standingOf(s, p)]));
  const top = s.total || RUNGS;
  return Array.from({ length: top + 1 }, (_, i) => {
    const rung = top - i;
    return { rung, points: pointsAt(rung), ledge: LEDGES.includes(rung), here: s.players.filter((p) => at.get(p) === rung) };
  });
}

/** The big screen's phase line. */
export function trPhase(s: TRView): string {
  if (s.done) return "Final scores";
  return s.phase === "reveal" ? "Reveal" : `Rung ${s.rung} of ${s.total}`;
}

/** The rung just closed, while its reveal is up: the answer and who climbed, fell or walked on it. */
export function rungOutcome(s: TRView): { rung: number; answer: string; climbed: string[]; missed: string[]; fell: string[]; walked: string[] } | null {
  const h = s.phase === "reveal" && !s.done ? s.history[s.history.length - 1] : undefined;
  if (!h) return null;
  const missed = h.missed ?? [];
  const climbed = Object.keys(h.picks).filter((p) => !h.fell.includes(p) && !missed.includes(p));
  return { rung: h.rung, answer: h.answer, climbed, missed, fell: h.fell, walked: h.walked };
}

/** This rung's outcome names `me`: they climbed, missed, fell or walked on it (not on an earlier rung). */
export const mineThisRung = (o: ReturnType<typeof rungOutcome>, me: string): boolean =>
  !!o && (o.climbed.includes(me) || o.missed.includes(me) || o.fell.includes(me) || o.walked.includes(me));

/** A climber's controls close at the deadline on the server clock; never while the game is paused, as that clock stands still. */
export const timeUp = (deadline: number, serverNow: number, paused: boolean): boolean => !paused && serverNow >= deadline;

/** Final standings. `ranked` reads only players, points and climbers, which a seat's view carries. */
export const trRanked = (s: TRView) => ranked(s as unknown as TRState);

/** "{name} wins!" or "It's a tie!" when more than one player shares first place. */
export function trHeadline(s: TRView): string {
  const rows = trRanked(s);
  const first = rows.filter((r) => r.place === 1);
  return first.length === 1 ? `${first[0]!.name} wins!` : "It's a tie!";
}
