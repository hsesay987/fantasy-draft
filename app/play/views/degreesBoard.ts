// Six Degrees' pure helpers for the room screens: the phase line and clock, the round's order, and an unfinished chain
// kept on this phone so a reload does not lose it.
import type { ChainRun } from "../../topicDraft/chain/rules";
import { REVEAL_MS, ranked, type DegreesRound, type DegreesView, type Finish } from "../../topicDraft/formats/degrees";
import { own } from "../../topicDraft/party/own";

export const degPhase = (s: Pick<DegreesView, "round" | "total" | "phase" | "done">) =>
  s.done ? "Final scores" : s.phase === "reveal" ? `Round ${s.round + 1} result` : `Round ${s.round + 1} of ${s.total}`;

export const degClock = (s: Pick<DegreesView, "phase" | "phaseAt" | "seconds" | "done">): { deadline: number; total: number } | null => {
  if (s.done) return null;
  const total = s.phase === "play" ? s.seconds * 1000 : REVEAL_MS;
  return { deadline: s.phaseAt + total, total };
};

export function degHeadline(s: Pick<DegreesView, "players" | "points">): string {
  const first = ranked(s).filter((r) => r.place === 1);
  return first.length === 1 ? `${first[0]!.name} wins!` : "It's a tie!";
}

/** A round's finishers, best first (fewest links, then fastest), then everyone who did not finish. */
export function roundOrder(players: string[], r: Pick<DegreesRound, "finishes">): { name: string; f: Finish | null }[] {
  return players.map((name) => ({ name, f: own(r.finishes, name) ?? null }))
    .sort((a, b) => (a.f?.links ?? 99) - (b.f?.links ?? 99) || (a.f?.at ?? 0) - (b.f?.at ?? 0));
}
export const took = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

const draftKey = (s: Pick<DegreesView, "startedAt" | "round">, me: string) => `toppic:degrees:${s.startedAt}:${s.round}:${me}`;
export function saveDraft(s: Pick<DegreesView, "startedAt" | "round">, me: string, run: ChainRun) {
  try { sessionStorage.setItem(draftKey(s, me), JSON.stringify(run.chain)); } catch { /* storage blocked */ }
}
/** This round's unfinished chain, if it still starts where the round does. */
export function loadDraft(s: Pick<DegreesView, "startedAt" | "round">, me: string, a: string, b: string): ChainRun | null {
  try {
    const chain: unknown = JSON.parse(sessionStorage.getItem(draftKey(s, me)) ?? "null");
    return Array.isArray(chain) && chain[0] === a && !chain.includes(b) && chain.every((x) => typeof x === "string") ? { a, b, chain, misses: 0, over: false, won: false } : null;
  } catch { return null; }
}
