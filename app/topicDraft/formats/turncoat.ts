// Turncoat: a debate party game. Everyone secretly picks a side of an everyday question. One player who picked is the
// turncoat and must argue the other side. Everyone makes their case, the room argues, then votes for the turncoat.
// Each right vote scores 2; a turncoat who gets away scores 3. Only a clear top vote catches them: a tie is an escape.
import { next as rand, shuffle } from "../rng";
import { has, own } from "../party/own";
import type { TurncoatQuestion } from "../turncoat/questions";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const ROUND_CHOICES = [2, 3, 5] as const;
export const DEFAULT_ROUNDS = 3;
/** Fewest sides picked for a round to go ahead: with two, the turncoat's rival knows at once. */
export const MIN_PICKS = 3;

export const PICK_MS = 20_000;
export const ROLE_MS = 8_000;
export const CASE_MS = 20_000;
export const OPEN_MS = 60_000;
export const VOTE_MS = 30_000;
export const REVEAL_MS = 15_000;

export const SPOT_POINTS = 2;
export const ESCAPE_POINTS = 3;

export type Side = "a" | "b";
export type Phase = "pick" | "role" | "case" | "open" | "vote" | "reveal";
/** Why a round ended with nobody scoring. */
export type CalledOff = "picks" | "left";

export type TurncoatRound = {
  question: TurncoatQuestion;
  turncoat: string | null;
  /** What everyone really picked. */
  picks: Record<string, Side>;
  votes: Record<string, string>;
  caught: boolean;
  gained: Record<string, number>;
  calledOff?: CalledOff;
};

export type TurncoatState = {
  players: string[];
  questions: TurncoatQuestion[];
  round: number;
  phase: Phase;
  phaseAt: number;
  picks: Record<string, Side>;
  turncoat: string | null;
  /** Speaking order: everyone who picked. */
  order: string[];
  speaker: number;
  votes: Record<string, string>;
  points: Record<string, number>;
  history: TurncoatRound[];
  done: boolean;
  seed: number;
};

export type TurncoatView = Omit<TurncoatState, "questions"> & {
  /** Only the questions asked so far. */
  questions: TurncoatQuestion[];
  total: number;
  /** Who has picked, and who has voted: never what. */
  picked: string[];
  voted: string[];
  /** The side each speaker is arguing. The turncoat's is the flipped one, and nothing says so. */
  sides: Record<string, Side>;
};

export const flip = (s: Side): Side => (s === "a" ? "b" : "a");

/** `count` questions, new ones first; ones in `avoid` come back only when the bank runs out. */
export function deal(bank: TurncoatQuestion[], count: number, avoid: string[], seed: number): [TurncoatQuestion[], number] {
  const [mixed, s] = shuffle(bank, seed);
  const seen = new Set(avoid);
  return [[...mixed.filter((q) => !seen.has(q.id)), ...mixed.filter((q) => seen.has(q.id))].slice(0, count), s];
}

const fresh = { picks: {}, turncoat: null, order: [], speaker: 0, votes: {} };

export function init(o: { players: string[]; bank: TurncoatQuestion[]; rounds: number; avoid?: string[]; seed: number; now: number }): TurncoatState {
  const [questions, seed] = deal(o.bank, o.rounds, o.avoid ?? [], o.seed);
  return {
    players: o.players, questions, round: 0, phase: "pick", phaseAt: o.now, ...fresh, done: !questions.length,
    points: Object.fromEntries(o.players.map((p) => [p, 0])), history: [], seed,
  };
}

export const speakerNow = (s: Pick<TurncoatState, "phase" | "order" | "speaker">): string | null => (s.phase === "case" ? s.order[s.speaker] ?? null : null);

export function pick(s: TurncoatState, by: string, side: unknown): TurncoatState {
  if (s.phase !== "pick" || !s.players.includes(by) || (side !== "a" && side !== "b") || own(s.picks, by) === side) return s;
  return { ...s, picks: { ...s.picks, [by]: side } };
}

export function vote(s: TurncoatState, by: string, target: string): TurncoatState {
  if (s.phase !== "vote" || !s.players.includes(by) || by === target || !s.order.includes(target) || own(s.votes, by) === target) return s;
  return { ...s, votes: { ...s.votes, [by]: target } };
}

/** The speaker is done early. */
export const spoke = (s: TurncoatState, by: string, now: number): TurncoatState => (speakerNow(s) === by ? nextSpeaker(s, now) : s);

/** The host moves the talking along: the next speaker, or the vote. */
export function skipTalk(s: TurncoatState, now: number): TurncoatState {
  if (s.phase === "case") return nextSpeaker(s, now);
  if (s.phase === "open") return { ...s, phase: "vote", phaseAt: now };
  return s;
}

const nextSpeaker = (s: TurncoatState, now: number): TurncoatState =>
  s.speaker + 1 < s.order.length ? { ...s, speaker: s.speaker + 1, phaseAt: now } : { ...s, phase: "open", phaseAt: now };

/** The picks are in: draws the turncoat and the speaking order, or calls the round off. */
function closePicks(s: TurncoatState, now: number): TurncoatState {
  const inRound = s.players.filter((p) => has(s.picks, p));
  if (inRound.length < MIN_PICKS) return callOff(s, "picks", now);
  const last = s.history[s.history.length - 1]?.turncoat;
  const can = inRound.filter((p) => p !== last); // never twice in a row; MIN_PICKS leaves at least two others
  const [r, s1] = rand(s.seed);
  const [order, seed] = shuffle(inRound, s1);
  return { ...s, turncoat: can[Math.floor(r * can.length)]!, order, speaker: 0, seed, phase: "role", phaseAt: now };
}

function callOff(s: TurncoatState, why: CalledOff, now: number): TurncoatState {
  const h: TurncoatRound = { question: s.questions[s.round]!, turncoat: s.turncoat, picks: s.picks, votes: s.votes, caught: false, gained: {}, calledOff: why };
  return { ...s, history: [...s.history, h], phase: "reveal", phaseAt: now };
}

/** Caught only when strictly more people voted for the turncoat than for anyone else. */
export function isCaught(votes: Record<string, string>, turncoat: string): boolean {
  const tally = new Map<string, number>();
  for (const v of Object.values(votes)) tally.set(v, (tally.get(v) ?? 0) + 1);
  const mine = tally.get(turncoat) ?? 0;
  return mine > 0 && [...tally].every(([p, n]) => p === turncoat || n < mine);
}

function closeVote(s: TurncoatState, now: number): TurncoatState {
  const t = s.turncoat!;
  const caught = isCaught(s.votes, t);
  const gained: Record<string, number> = Object.fromEntries(Object.keys(s.votes).filter((p) => own(s.votes, p) === t).map((p) => [p, SPOT_POINTS]));
  if (!caught) gained[t] = ESCAPE_POINTS;
  const points = Object.fromEntries(s.players.map((p) => [p, (own(s.points, p) ?? 0) + (own(gained, p) ?? 0)]));
  const h: TurncoatRound = { question: s.questions[s.round]!, turncoat: t, picks: s.picks, votes: s.votes, caught, gained };
  return { ...s, points, history: [...s.history, h], phase: "reveal", phaseAt: now };
}

/** On from a reveal: the next question, or the end. */
export function next(s: TurncoatState, now: number): TurncoatState {
  if (s.phase !== "reveal" || s.done) return s;
  if (s.round + 1 >= s.questions.length) return { ...s, done: true };
  return { ...s, ...fresh, round: s.round + 1, phase: "pick", phaseAt: now };
}

/** Moves on once everyone still here has acted, skips a speaker who left, and calls off a round whose turncoat left. */
export function settle(s: TurncoatState, gone: string[], now: number): TurncoatState {
  const here = s.players.filter((p) => !gone.includes(p));
  if (!here.length || s.done || s.phase === "reveal") return s;
  if (s.phase === "pick") {
    // A pick left behind is dropped, so nobody who left can be drawn when the clock runs out.
    const x = gone.some((p) => has(s.picks, p)) ? { ...s, picks: Object.fromEntries(Object.entries(s.picks).filter(([p]) => !gone.includes(p))) } : s;
    return here.every((p) => has(x.picks, p)) ? closePicks(x, now) : x;
  }
  if (s.turncoat && gone.includes(s.turncoat)) return callOff(s, "left", now);
  if (s.phase === "case") {
    let x = s;
    for (let who = speakerNow(x); who && gone.includes(who); who = speakerNow(x)) x = nextSpeaker(x, now);
    return x;
  }
  if (s.phase === "vote") return here.every((p) => has(s.votes, p)) ? closeVote(s, now) : s;
  return s;
}

export function tick(s: TurncoatState, now: number): TurncoatState {
  if (s.done) return s;
  const late = (ms: number) => now - s.phaseAt >= ms;
  switch (s.phase) {
    case "pick": return late(PICK_MS) ? closePicks(s, now) : s;
    case "role": return late(ROLE_MS) ? { ...s, phase: "case", phaseAt: now } : s;
    case "case": return late(CASE_MS) ? nextSpeaker(s, now) : s;
    case "open": return late(OPEN_MS) ? { ...s, phase: "vote", phaseAt: now } : s;
    case "vote": return late(VOTE_MS) ? closeVote(s, now) : s;
    case "reveal": return late(REVEAL_MS) ? next(s, now) : s;
    default: return s;
  }
}

/** The clock of the phase that is running. */
export const phaseMs = (p: Phase): number => ({ pick: PICK_MS, role: ROLE_MS, case: CASE_MS, open: OPEN_MS, vote: VOTE_MS, reveal: REVEAL_MS })[p];

/** Questions played, so a rematch deals new ones. */
export const seenKeys = (s: TurncoatState) => s.questions.slice(0, s.round + 1).map((q) => q.id);

/** What one phone may know: its own pick, role and vote. Everyone else's stay on the server until the reveal. */
export function redactFor(s: TurncoatState, me: string | null): TurncoatView {
  const open = s.phase === "reveal";
  const mine = <T,>(m: Record<string, T>): Record<string, T> => (me !== null && has(m, me) ? { [me]: m[me]! } : {});
  const talking = s.phase === "case" || s.phase === "open" || s.phase === "vote" || open;
  return {
    ...s,
    questions: s.questions.slice(0, s.round + 1),
    total: s.questions.length,
    picks: open ? s.picks : mine(s.picks),
    votes: open ? s.votes : mine(s.votes),
    turncoat: open || (me !== null && s.turncoat === me) ? s.turncoat : null,
    picked: s.players.filter((p) => has(s.picks, p)),
    voted: s.players.filter((p) => has(s.votes, p)),
    sides: talking ? Object.fromEntries(s.order.map((p) => [p, p === s.turncoat ? flip(s.picks[p]!) : s.picks[p]!])) : {},
    seed: 0,
  };
}
