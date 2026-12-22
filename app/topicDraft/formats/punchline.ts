// Punch Line: a writing party game. Each round is a card. An answer card asks everyone to write the funniest answer, then
// everyone votes for their favourite without knowing who wrote what: a point per vote, and 2 more for the most votes.
// A "who" card asks the room to vote for a person in it; picking the room's top choice scores a point. Nobody votes
// for themselves. The host can strike an answer out during the vote, and its votes go with it.
import { shuffle } from "../rng";
import { has, own } from "../party/own";
import type { PunchCard } from "../punchline/cards";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const ROUND_CHOICES = [3, 5, 8] as const;
export const DEFAULT_ROUNDS = 5;
/** Every third card asks about the people in the room. */
export const WHO_EVERY = 3;
export const MAX_ANSWER = 80;
/** Fewest answers for a vote: one alone has nothing to beat. */
export const MIN_ANSWERS = 2;

export const WRITE_MS = 60_000;
export const VOTE_MS = 30_000;
export const WHO_MS = 20_000;
export const REVEAL_MS = 15_000;

export const VOTE_POINTS = 1;
export const TOP_BONUS = 2;
export const WHO_POINTS = 1;

export type Phase = "write" | "vote" | "reveal";

export type PunchRound = {
  card: PunchCard;
  /** Author's name to answer, and the order they were shown in. */
  answers: Record<string, string>;
  order: string[];
  struck: string[];
  /** Answer cards: voter to the author they picked. Who cards: voter to the person they named. */
  votes: Record<string, string>;
  /** Who cards: the room's top choice (more than one on a tie). Answer cards: the authors with the most votes. */
  top: string[];
  gained: Record<string, number>;
  /** Fewer than two answers came in, so there was nothing to vote on. */
  calledOff?: true;
};

export type PunchState = {
  players: string[];
  cards: PunchCard[];
  round: number;
  phase: Phase;
  phaseAt: number;
  answers: Record<string, string>;
  /** Authors in the order their answers are shown: drawn when writing closes. */
  order: string[];
  struck: string[];
  /** Answer cards: voter to an index into `order`. */
  picks: Record<string, number>;
  /** Who cards: voter to the person they named. */
  named: Record<string, string>;
  points: Record<string, number>;
  history: PunchRound[];
  done: boolean;
  seed: number;
};

/** One answer as every phone sees it while votes are open: the words, never who wrote them. */
export type Entry = { text: string; struck: boolean };
export type PunchView = Omit<PunchState, "cards" | "answers" | "order" | "picks" | "named"> & {
  cards: PunchCard[];
  total: number;
  /** Your own answer this round, if you wrote one. */
  mine: string | null;
  /** The answers being voted on, in order; empty while writing. */
  entries: Entry[];
  /** Which entry is yours, so you can't vote for it. */
  mineAt: number | null;
  myPick: number | null;
  myName: string | null;
  /** Who has written, and who has voted: never what. */
  wrote: string[];
  voted: string[];
};

/** `count` cards, every WHO_EVERY-th a who card, new ones first; ones in `avoid` come back only when a bank runs out. */
export function deal(bank: PunchCard[], count: number, avoid: string[], seed: number): [PunchCard[], number] {
  const seen = new Set(avoid);
  const [mixed, s] = shuffle(bank, seed);
  const fresh = (kind: PunchCard["kind"]) => [...mixed.filter((c) => c.kind === kind && !seen.has(c.id)), ...mixed.filter((c) => c.kind === kind && seen.has(c.id))];
  const answers = fresh("answer"), whos = fresh("who"), out: PunchCard[] = [];
  for (let i = 0; i < count; i++) {
    const c = (i + 1) % WHO_EVERY === 0 ? whos.shift() ?? answers.shift() : answers.shift() ?? whos.shift();
    if (c) out.push(c);
  }
  return [out, s];
}

const fresh = { answers: {}, order: [], struck: [], picks: {}, named: {} };
const startPhase = (c: PunchCard | undefined): Phase => (c?.kind === "who" ? "vote" : "write");

export function init(o: { players: string[]; bank: PunchCard[]; rounds: number; avoid?: string[]; seed: number; now: number }): PunchState {
  const [cards, seed] = deal(o.bank, o.rounds, o.avoid ?? [], o.seed);
  return {
    players: o.players, cards, round: 0, phase: startPhase(cards[0]), phaseAt: o.now, ...fresh, done: !cards.length,
    points: Object.fromEntries(o.players.map((p) => [p, 0])), history: [], seed,
  };
}

const card = (s: PunchState) => s.cards[s.round]!;
/** Spaces squeezed, control characters gone, at most MAX_ANSWER long. */
export const cleanAnswer = (t: unknown) => (typeof t === "string" ? t.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_ANSWER) : "");

/** An answer, or a changed one, while writing is open. */
export function write(s: PunchState, by: string, text: unknown): PunchState {
  const t = cleanAnswer(text);
  if (s.done || s.phase !== "write" || !s.players.includes(by) || !t || own(s.answers, by) === t) return s;
  return { ...s, answers: { ...s.answers, [by]: t } };
}

/** Whether someone has an answer left to vote for: not their own, not struck. */
const canPick = (s: PunchState, p: string) => s.order.some((a) => a !== p && !s.struck.includes(a));

/** A vote for an answer, by its place in the list. Changeable until the vote closes. */
export function pickAnswer(s: PunchState, by: string, at: unknown): PunchState {
  const author = typeof at === "number" && Number.isInteger(at) ? s.order[at] : undefined;
  if (s.done || s.phase !== "vote" || card(s).kind !== "answer" || !s.players.includes(by) || !author || author === by || s.struck.includes(author) || own(s.picks, by) === at) return s;
  return { ...s, picks: { ...s.picks, [by]: at as number } };
}

/** A who card: name someone in the room other than yourself. */
export function name(s: PunchState, by: string, target: string): PunchState {
  if (s.done || s.phase !== "vote" || card(s).kind !== "who" || !s.players.includes(by) || by === target || !s.players.includes(target) || own(s.named, by) === target) return s;
  return { ...s, named: { ...s.named, [by]: target } };
}

/** The host strikes an answer out: it can't be voted for, and votes already on it are dropped. */
export function strike(s: PunchState, at: unknown): PunchState {
  const author = typeof at === "number" && Number.isInteger(at) ? s.order[at] : undefined;
  if (s.done || s.phase !== "vote" || card(s).kind !== "answer" || !author || s.struck.includes(author)) return s;
  return { ...s, struck: [...s.struck, author], picks: Object.fromEntries(Object.entries(s.picks).filter(([, i]) => i !== at)) };
}

/** Writing closes: the answers are shuffled for the vote, or the round is called off with too few. */
function closeWrite(s: PunchState, now: number): PunchState {
  const authors = s.players.filter((p) => has(s.answers, p));
  if (authors.length < MIN_ANSWERS) {
    const h: PunchRound = { card: card(s), answers: s.answers, order: authors, struck: [], votes: {}, top: [], gained: {}, calledOff: true };
    return { ...s, history: [...s.history, h], phase: "reveal", phaseAt: now };
  }
  const [order, seed] = shuffle(authors, s.seed);
  return { ...s, order, seed, phase: "vote", phaseAt: now };
}

/** The names with the most votes, if anyone got one. */
export function topOf(votes: Record<string, string>): string[] {
  const tally = new Map<string, number>();
  for (const v of Object.values(votes)) tally.set(v, (tally.get(v) ?? 0) + 1);
  const most = Math.max(0, ...tally.values());
  return most ? [...tally].filter(([, n]) => n === most).map(([p]) => p) : [];
}

function closeVote(s: PunchState, now: number): PunchState {
  const c = card(s), gained: Record<string, number> = {};
  const add = (p: string, n: number) => { gained[p] = (gained[p] ?? 0) + n; };
  let votes: Record<string, string>, top: string[];
  if (c.kind === "answer") {
    votes = Object.fromEntries(Object.entries(s.picks).map(([v, i]) => [v, s.order[i]!]).filter(([, a]) => !s.struck.includes(a!)));
    top = topOf(votes);
    for (const a of Object.values(votes)) add(a, VOTE_POINTS);
    for (const a of top) add(a, TOP_BONUS);
  } else {
    votes = s.named;
    top = topOf(votes);
    for (const [v, p] of Object.entries(votes)) if (top.includes(p)) add(v, WHO_POINTS);
  }
  const points = Object.fromEntries(s.players.map((p) => [p, (own(s.points, p) ?? 0) + (own(gained, p) ?? 0)]));
  const h: PunchRound = { card: c, answers: s.answers, order: s.order, struck: s.struck, votes, top, gained };
  return { ...s, points, history: [...s.history, h], phase: "reveal", phaseAt: now };
}

/** On from a reveal: the next card, or the end. */
export function next(s: PunchState, now: number): PunchState {
  if (s.phase !== "reveal" || s.done) return s;
  if (s.round + 1 >= s.cards.length) return { ...s, done: true };
  return { ...s, ...fresh, round: s.round + 1, phase: startPhase(s.cards[s.round + 1]), phaseAt: now };
}

/** Moves on early once everyone still here has written, or voted (or has nothing left to vote for). */
export function settle(s: PunchState, gone: string[], now: number): PunchState {
  const here = s.players.filter((p) => !gone.includes(p));
  if (!here.length || s.done || s.phase === "reveal") return s;
  if (s.phase === "write") return here.every((p) => has(s.answers, p)) ? closeWrite(s, now) : s;
  if (card(s).kind === "who") return here.every((p) => has(s.named, p)) ? closeVote(s, now) : s;
  return here.every((p) => has(s.picks, p) || !canPick(s, p)) ? closeVote(s, now) : s;
}

export function tick(s: PunchState, now: number): PunchState {
  if (s.done) return s;
  const late = (ms: number) => now - s.phaseAt >= ms;
  if (s.phase === "write") return late(WRITE_MS) ? closeWrite(s, now) : s;
  if (s.phase === "vote") return late(phaseMs(s)) ? closeVote(s, now) : s;
  return late(REVEAL_MS) ? next(s, now) : s;
}

/** The clock of the phase that is running. */
export const phaseMs = (s: Pick<PunchState, "phase" | "cards" | "round">): number =>
  s.phase === "write" ? WRITE_MS : s.phase === "reveal" ? REVEAL_MS : s.cards[s.round]?.kind === "who" ? WHO_MS : VOTE_MS;

/** Cards played, so a rematch deals new ones. */
export const seenKeys = (s: PunchState) => s.cards.slice(0, s.round + 1).map((c) => c.id);

/** What one phone may know: its own answer and vote. Who wrote what, and how others voted, wait for the reveal. */
export function redactFor(s: PunchState, me: string | null): PunchView {
  const { answers, order, picks, named, cards, ...rest } = s;
  const voting = s.phase === "vote" && cards[s.round]?.kind === "answer";
  const at = me === null ? -1 : order.indexOf(me);
  return {
    ...rest,
    cards: cards.slice(0, s.round + 1),
    total: cards.length,
    mine: me !== null && has(answers, me) ? answers[me]! : null,
    entries: voting ? order.map((a) => ({ text: answers[a]!, struck: s.struck.includes(a) })) : [],
    mineAt: voting && at >= 0 ? at : null,
    myPick: me !== null && has(picks, me) ? picks[me]! : null,
    myName: me !== null && has(named, me) ? named[me]! : null,
    // Struck authors stay secret too: the list only says which entries are out.
    struck: [],
    wrote: s.players.filter((p) => has(answers, p)),
    voted: s.players.filter((p) => has(picks, p) || has(named, p)),
    seed: 0,
  };
}
