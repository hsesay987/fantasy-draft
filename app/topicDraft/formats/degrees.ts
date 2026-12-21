// Six Degrees in a room: everyone gets the same two people and links them on their own phone. A finished chain can be
// beaten until the clock runs out; the shortest chain takes the round. Pure, and it never loads a topic file: the server
// deals the pairs and checks each chain against the topic's records (chain/party.ts) before it gets here.
import { own } from "../party/own";
import { CHAIN_SECONDS, PARTY_LINKS, type ChainDeal } from "../chain/party";

/** A late tap still counts this long after the clock shows zero. */
export const FINISH_GRACE_MS = 1500;
export const REVEAL_MS = 30_000;
export const POINTS = { best: 3, same: 2, finished: 1 } as const;

/** `chain` is empty in a view that may not see it yet; `at` is ms into the round. */
export type Finish = { links: number; at: number; chain: string[] };
export type DegreesRound = ChainDeal & { finishes: Record<string, Finish>; gained: Record<string, number> };
export type DegreesState = {
  players: string[];
  deals: ChainDeal[];
  seconds: number;
  round: number;
  phase: "play" | "reveal";
  /** Each player's shortest finished chain this round. */
  finishes: Record<string, Finish>;
  /** Players with nothing more to send this round. */
  locked: string[];
  points: Record<string, number>;
  history: DegreesRound[];
  gone: string[];
  phaseAt: number;
  startedAt: number;
  done: boolean;
};
export type DegreesView = DegreesState & { total: number };

export function init(o: { players: string[]; deals: ChainDeal[]; seconds?: number; now: number }): DegreesState {
  return {
    players: o.players, deals: o.deals, seconds: (CHAIN_SECONDS as readonly number[]).includes(o.seconds ?? 0) ? o.seconds! : 90,
    round: 0, phase: "play", finishes: {}, locked: [], points: Object.fromEntries(o.players.map((p) => [p, 0])), history: [],
    gone: [], phaseAt: o.now, startedAt: o.now, done: o.deals.length === 0,
  };
}

const playing = (s: DegreesState, by: string, now: number) =>
  !s.done && s.phase === "play" && s.players.includes(by) && !s.locked.includes(by) && now - s.phaseAt < s.seconds * 1000 + FINISH_GRACE_MS;

/** A finished chain. Only a shorter one replaces an earlier one; nobody can beat the shortest there is, so it also locks. */
export function finish(s: DegreesState, by: string, chain: unknown, now: number): DegreesState {
  if (!playing(s, by, now)) return s;
  const deal = s.deals[s.round]!;
  if (!Array.isArray(chain) || chain.length < 2 || chain.length > PARTY_LINKS + 1 || chain[0] !== deal.a || chain.at(-1) !== deal.b) return s;
  const links = chain.length - 1, before = own(s.finishes, by);
  if (before && before.links <= links) return s;
  const t = { ...s, finishes: { ...s.finishes, [by]: { links, chain: chain as string[], at: Math.min(now - s.phaseAt, s.seconds * 1000) } } };
  return links <= deal.best.length - 1 ? lock(t, by, now) : t;
}

/** Done for this round, finished or not. The round ends once everyone still here is. */
export function lock(s: DegreesState, by: string, now: number): DegreesState {
  if (!playing(s, by, now)) return s;
  const t = { ...s, locked: [...s.locked, by] };
  return allLocked(t) ? reveal(t, now) : t;
}
const allLocked = (s: DegreesState) => {
  const here = s.players.filter((p) => !s.gone.includes(p));
  return here.length > 0 && here.every((p) => s.locked.includes(p));
};

/** 3 for the shortest chain (the fastest of them), 2 for matching it, 1 for any other finish. */
export function scoreRound(players: string[], finishes: Record<string, Finish>): Record<string, number> {
  const all = players.flatMap((p) => own(finishes, p) ?? []);
  const links = Math.min(...all.map((f) => f.links)), at = Math.min(...all.filter((f) => f.links === links).map((f) => f.at));
  return Object.fromEntries(players.map((p) => {
    const f = own(finishes, p);
    return [p, !f ? 0 : f.links > links ? POINTS.finished : f.at > at ? POINTS.same : POINTS.best];
  }));
}

function reveal(s: DegreesState, now: number): DegreesState {
  const gained = scoreRound(s.players, s.finishes);
  return {
    ...s, phase: "reveal", finishes: {}, locked: [], phaseAt: now,
    points: Object.fromEntries(s.players.map((p) => [p, (own(s.points, p) ?? 0) + gained[p]!])),
    history: [...s.history, { ...s.deals[s.round]!, finishes: s.finishes, gained }],
  };
}

/** Host skip: ends the round, or moves on from its result. */
export function next(s: DegreesState, now: number): DegreesState {
  if (s.done) return s;
  if (s.phase === "play") return reveal(s, now);
  return s.round + 1 >= s.deals.length ? { ...s, done: true, phaseAt: now } : { ...s, round: s.round + 1, phase: "play", finishes: {}, locked: [], phaseAt: now };
}

export function tick(s: DegreesState, now: number): DegreesState {
  if (s.done) return s;
  return now - s.phaseAt >= (s.phase === "play" ? s.seconds * 1000 + FINISH_GRACE_MS : REVEAL_MS) ? next(s, now) : s;
}

/** Records who has left; they are not waited for, and what they finished still counts. */
export function settle(s: DegreesState, gone: string[], now: number): DegreesState {
  if (s.done) return s;
  const g = s.players.filter((p) => gone.includes(p));
  const t = g.length === s.gone.length && g.every((p) => s.gone.includes(p)) ? s : { ...s, gone: g };
  return t.phase === "play" && allLocked(t) ? reveal(t, now) : t;
}

/** Players by points, highest first; ties share a place. */
export function ranked(s: Pick<DegreesState, "players" | "points">): { name: string; points: number; place: number }[] {
  const rows = s.players.map((name) => ({ name, points: own(s.points, name) ?? 0 })).sort((a, b) => b.points - a.points);
  return rows.map((r) => ({ ...r, place: rows.findIndex((x) => x.points === r.points) + 1 }));
}

export const dealKey = (d: Pick<ChainDeal, "topic" | "a" | "b">) => `dc:${d.topic}:${d.a}:${d.b}`;
export const seenKeys = (s: DegreesState): string[] => s.history.map(dealKey);

/**
 * What one seat may see. Never a pair still to come, nor the open round's shortest chain. While playing, other players
 * show only how many links they finished in.
 */
export function redactFor(s: DegreesState, me: string | null): DegreesView {
  const open = !s.done && s.phase === "play";
  return {
    ...s, total: s.deals.length,
    deals: s.deals.slice(0, s.round + 1).map((d, i) => (open && i === s.round ? { ...d, best: [] } : d)),
    finishes: Object.fromEntries(Object.entries(s.finishes).map(([p, f]) => [p, p === me ? f : { ...f, chain: [] }])),
  };
}
