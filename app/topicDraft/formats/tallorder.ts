// Tall Order: partners against the other pairs. Every round all teams get the same ten-word question. One partner (the
// Builder) sees it with its answer and hides words; the other (the Guesser) answers from the words left. Each hidden word
// is a floor: a right answer adds that many to the team's tower, a wrong one or none knocks them off. Partners swap every
// round, and the first tower to 30 wins. Two players build one tower together against a round limit.
// This file is pure and ships to phones, so it never imports the questions: the server passes the deck in.
import { shuffle } from "../rng";
import { own } from "../party/own";
import { closestAnswer, fold } from "../spelling";
import type { TallCard } from "../tallorder/types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const WORDS = 10;
export const START_FLOORS = 10;
export const TARGET = 30;
export const MAX_ROUNDS = 12;
/** Two players: the rounds they have to reach the target. */
export const DUO_ROUNDS = 8;
/** Extra rounds to split a tie at the top before it is shared. */
export const MAX_OVERTIME = 3;
export const MAX_GUESS = 60;

export const BUILD_MS = 30_000;
export const GUESS_MS = 30_000;
export const REVEAL_MS = 15_000;

/** The one pool: it has no topic. */
export const TALL_POOL = "tallorder";

export type Phase = "build" | "guess" | "reveal";
export type Guess = { by: string; text: string };
/** A team's move this round. `voided`: someone it needed has left, so nothing is won or lost. */
export type TeamPlay = { hidden: number[]; locked: boolean; guess: Guess | null; voided?: true };
export type RoundPlay = { team: number; builder: string; hidden: number[]; guess: Guess | null; right: boolean; change: number; voided?: true };
export type TallRound = { q: string; answer: string; plays: RoundPlay[] };

export type TallState = {
  players: string[];
  /** Members by team. A team that dropped out keeps its place, empty. */
  teams: string[][];
  out: number[];
  /** Players who left for good. */
  gone: string[];
  cards: TallCard[];
  round: number;
  phase: Phase;
  phaseAt: number;
  plays: TeamPlay[];
  /** The towers, in floors. */
  teamPoints: number[];
  /** Each player's tower, for the room's scoreboards. */
  points: Record<string, number>;
  history: TallRound[];
  /** One team playing against the round limit. */
  duo: boolean;
  overtime: number;
  /** The winning teams, once done: none when two players ran out of rounds. */
  won: number[];
  done: boolean;
  seed: number;
};

export type Role = "build" | "guess" | "watch";
/** What one phone is sent. The question and answer go to Builders only; a Guesser gets the words left showing. */
export type TallView = Omit<TallState, "cards" | "plays"> & {
  total: number;
  role: Role;
  team: number | null;
  q: string[] | null;
  answer: string | null;
  /** The question with null for each gap, once the Builders are done. */
  shown: (string | null)[] | null;
  /** Your team's hidden words, by place: for its Builder only. */
  hidden: number[];
  /** Floors your team has at stake. */
  stake: number;
  myGuess: string | null;
  /** Who has finished their part of this phase: never what they did. */
  locked: string[];
};

/** Teams of two, and one of three for an odd number. The host's pairs are kept while they fit: when seats have gone, the
 * pair that lost someone is the one split up. */
export function pairUp(players: string[], map: Record<string, number>): string[][] {
  const count = Math.max(1, Math.floor(players.length / 2)), loose: string[] = [];
  const picked: string[][] = Array.from({ length: Math.max(count, MAX_PLAYERS / 2) }, () => []);
  for (const p of players) {
    const t = own(map, p), at = typeof t === "number" ? picked[t] : undefined;
    (at && at.length < 2 ? at : loose).push(p);
  }
  const teams = picked.slice(0, count);
  for (const pair of picked.slice(count)) {
    const free = pair.length === 2 ? [0, 1].map((n) => teams.findIndex((t) => t.length === n)).find((k) => k >= 0) : undefined;
    if (free === undefined) { loose.push(...pair); continue; }
    loose.push(...teams[free]!);
    teams[free] = pair;
  }
  for (const p of loose) (teams.find((t) => t.length < 2) ?? teams.at(-1)!).push(p);
  return teams;
}

const liveTeams = (s: Pick<TallState, "teams" | "out">) => s.teams.map((_, i) => i).filter((i) => !s.out.includes(i));
const newPlays = (teams: string[][]): TeamPlay[] => teams.map(() => ({ hidden: [], locked: false, guess: null }));
export const wordsOf = (q: string) => q.split(" ");

export function init(o: { players: string[]; teamMap: Record<string, number>; deck: TallCard[]; avoid?: string[]; seed: number; now: number }): TallState {
  const teams = pairUp(o.players, o.teamMap), duo = teams.length === 1, seen = new Set(o.avoid ?? []);
  const [mixed, seed] = shuffle(o.deck, o.seed);
  const cards = [...mixed.filter((c) => !seen.has(c.id)), ...mixed.filter((c) => seen.has(c.id))].slice(0, duo ? DUO_ROUNDS : MAX_ROUNDS + MAX_OVERTIME);
  return {
    players: o.players, teams, out: [], gone: [], cards, round: 0, phase: "build", phaseAt: o.now, plays: newPlays(teams),
    teamPoints: teams.map(() => START_FLOORS), points: Object.fromEntries(o.players.map((p) => [p, START_FLOORS])),
    history: [], duo, overtime: 0, won: [], done: !cards.length, seed,
  };
}

const teamOf = (s: Pick<TallState, "teams">, p: string) => s.teams.findIndex((t) => t.includes(p));
export const builderOf = (s: Pick<TallState, "teams" | "round">, team: number): string => { const m = s.teams[team]!; return m[s.round % m.length]!; };
export const guessersOf = (s: Pick<TallState, "teams" | "round">, team: number): string[] => s.teams[team]!.filter((p) => p !== builderOf(s, team));
const setPlay = (s: TallState, team: number, p: Partial<TeamPlay>): TallState => ({ ...s, plays: s.plays.map((x, i) => (i === team ? { ...x, ...p } : x)) });

/** The team a Builder may still change, or -1. */
function building(s: TallState, by: string): number {
  const t = teamOf(s, by);
  return !s.done && s.phase === "build" && t >= 0 && builderOf(s, t) === by && !s.plays[t]!.locked && !s.plays[t]!.voided ? t : -1;
}

/** The Builder's choice so far: the whole set of hidden words each time, in the order they were tapped. */
export function hide(s: TallState, by: string, cells: unknown): TallState {
  const t = building(s, by);
  if (t < 0 || !Array.isArray(cells) || cells.length > WORDS || new Set(cells).size !== cells.length || !cells.every((c) => Number.isInteger(c) && c >= 0 && c < WORDS)) return s;
  return setPlay(s, t, { hidden: [...cells] as number[] });
}

export function lock(s: TallState, by: string, now: number): TallState {
  const t = building(s, by);
  if (t < 0 || s.plays[t]!.hidden.length < 1 || s.plays[t]!.hidden.length >= WORDS) return s;
  return advance(setPlay(s, t, { locked: true }), now);
}

/** Spaces squeezed, control characters gone, at most MAX_GUESS long. */
export const cleanGuess = (t: unknown) => (typeof t === "string" ? t.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_GUESS) : "");

/** The team's one answer: the first a Guesser sends. */
export function guess(s: TallState, by: string, text: unknown, now: number): TallState {
  const t = teamOf(s, by), clean = cleanGuess(text);
  if (s.done || s.phase !== "guess" || t < 0 || builderOf(s, t) === by || s.plays[t]!.guess || s.plays[t]!.voided || !clean) return s;
  return advance(setPlay(s, t, { guess: { by, text: clean } }), now);
}

/** Short words are one letter away from too many others (bat and cat, corn and acorn), so those must be spelled right. */
const TYPO_MIN = 5;
/** "owls" for Owl, "butterfly" for Butterflies. */
const single = (t: string) => t.replace(/ies$/, "y").replace(/([^s])s$/, "$1");
const same = (a: string, b: string) => { const x = fold(a), y = fold(b); return x === y || single(x) === single(y); };

/** Right when it is an answer, give or take a typo. A typo as close to something else real is that, not this. */
export function isRight(card: Pick<TallCard, "answers" | "not">, text: unknown): boolean {
  const t = fold(cleanGuess(text));
  if (!t) return false;
  const not = card.not ?? [];
  if (card.answers.some((a) => same(a, t))) return true;
  if (not.some((a) => same(a, t))) return false;
  const near = closestAnswer(t, [...not, ...card.answers.filter((a) => fold(a).replace(/ /g, "").length >= TYPO_MIN)]);
  return near !== null && card.answers.includes(near);
}

/** A team can play while its Builder and at least one Guesser are here. */
const canPlay = (s: TallState, team: number) => !s.gone.includes(builderOf(s, team)) && guessersOf(s, team).some((p) => !s.gone.includes(p));

/** On to guessing, or to the reveal, once every team still playing is ready. */
function advance(s: TallState, now: number): TallState {
  if (s.done) return s;
  const ready = (i: number) => { const p = s.plays[i]!; return !!p.voided || (s.phase === "build" ? p.locked : !!p.guess); };
  if (s.phase === "reveal" || !liveTeams(s).every(ready)) return s;
  return s.phase === "build" ? closeBuild(s, now) : closeGuess(s, now);
}

/** The Builders' time is up: what they tapped stands, kept to at least one word hidden and one shown. */
function closeBuild(s: TallState, now: number): TallState {
  let seed = s.seed;
  const plays = s.plays.map((p, i) => {
    if (p.locked || p.voided || s.out.includes(i)) return p;
    if (p.hidden.length) return { ...p, hidden: p.hidden.slice(0, WORDS - 1), locked: true };
    const [order, n] = shuffle(Array.from({ length: WORDS }, (_, k) => k), seed);
    seed = n;
    return { ...p, hidden: [order[0]!], locked: true };
  });
  return { ...s, plays, seed, phase: "guess", phaseAt: now };
}

const withPoints = (s: TallState): TallState => ({ ...s, points: Object.fromEntries(s.players.map((p) => { const t = teamOf(s, p); return [p, t < 0 ? own(s.points, p) ?? 0 : s.teamPoints[t]!]; })) });

function closeGuess(s: TallState, now: number): TallState {
  const c = s.cards[s.round]!, teamPoints = [...s.teamPoints];
  const plays = liveTeams(s).map((team): RoundPlay => {
    const p = s.plays[team]!, voided = !!p.voided;
    const right = !voided && !!p.guess && isRight(c, p.guess.text);
    const before = teamPoints[team]!, after = voided ? before : Math.max(0, before + (right ? 1 : -1) * p.hidden.length);
    teamPoints[team] = after;
    return { team, builder: builderOf(s, team), hidden: [...p.hidden].sort((a, b) => a - b), guess: p.guess, right, change: after - before, ...(voided ? { voided: true as const } : {}) };
  });
  return withPoints({ ...s, teamPoints, history: [...s.history, { q: c.q, answer: c.answers[0]!, plays }], phase: "reveal", phaseAt: now });
}

const end = (s: TallState, won: number[]): TallState => ({ ...s, done: true, won });

/** People who left are taken off their teams, and a partner left alone joins another one. */
function regroup(s: TallState): TallState {
  const teams = s.teams.map((t) => t.filter((p) => !s.gone.includes(p)));
  const joinable = (but: number) => teams.map((_, i) => i).filter((i) => i !== but && teams[i]!.length > 0);
  teams.forEach((t, i) => {
    if (t.length !== 1) return;
    const to = joinable(i).sort((a, b) => teams[a]!.length - teams[b]!.length || s.teamPoints[a]! - s.teamPoints[b]!)[0];
    if (to === undefined) return;
    teams[to] = [...teams[to]!, t[0]!];
    teams[i] = [];
  });
  return withPoints({ ...s, teams, out: teams.map((_, i) => i).filter((i) => !teams[i]!.length) });
}

/** On from a reveal: the end, or the next question with the jobs swapped. */
export function next(s: TallState, now: number): TallState {
  if (s.phase !== "reveal" || s.done) return s;
  const played = s.history.length, here = liveTeams(s).filter((i) => s.teams[i]!.some((p) => !s.gone.includes(p)));
  const live = here.length ? here : liveTeams(s), top = Math.max(...live.map((i) => s.teamPoints[i]!));
  let overtime = s.overtime;
  if (s.duo) {
    if (top >= TARGET) return end(s, [0]);
    if (played >= DUO_ROUNDS) return end(s, []);
  } else if (top >= TARGET || played >= MAX_ROUNDS) {
    const leaders = live.filter((i) => s.teamPoints[i] === top);
    if (leaders.length === 1 || overtime >= MAX_OVERTIME) return end(s, leaders);
    overtime++;
  }
  const g = regroup(s), left = liveTeams(g);
  if (!s.duo && left.length === 1) return end(g, left);
  if (s.round + 1 >= s.cards.length) return end(g, s.duo ? [] : left.filter((i) => g.teamPoints[i] === Math.max(...left.map((k) => g.teamPoints[k]!))));
  return { ...g, overtime, round: s.round + 1, phase: "build", phaseAt: now, plays: newPlays(g.teams) };
}

/** Nobody waits for people who left. A team that lost its Builder or its last Guesser sits this round out, even if they
 * had already done their part: nothing is won or lost. */
export function settle(s: TallState, gone: string[], now: number): TallState {
  if (s.done) return s;
  const changed = gone.length !== s.gone.length || gone.some((p) => !s.gone.includes(p));
  let x = changed ? { ...s, gone: [...gone] } : s;
  const here = x.players.filter((p) => !gone.includes(p));
  if (here.length < 2) return end(x, []);
  if (x.phase !== "reveal") for (const i of liveTeams(x)) if (!x.plays[i]!.voided && !canPlay(x, i)) x = setPlay(x, i, { voided: true });
  return advance(x, now);
}

export function tick(s: TallState, now: number): TallState {
  if (s.done || now - s.phaseAt < phaseMs(s)) return s;
  return s.phase === "build" ? closeBuild(s, now) : s.phase === "guess" ? closeGuess(s, now) : next(s, now);
}

export const phaseMs = (s: Pick<TallState, "phase">): number => (s.phase === "build" ? BUILD_MS : s.phase === "guess" ? GUESS_MS : REVEAL_MS);

/** Questions played, so a rematch deals new ones. */
export const seenKeys = (s: TallState) => s.cards.slice(0, s.round + 1).map((c) => c.id);

/** What one phone may know. Each field is named here on purpose: a new one stays off the phones until it is added. */
export function redactFor(s: TallState, me: string | null): TallView {
  const team = me === null ? -1 : teamOf(s, me), open = s.phase !== "reveal" && !s.done;
  const role: Role = team < 0 || s.out.includes(team) ? "watch" : builderOf(s, team) === me ? "build" : "guess";
  const play = role === "watch" ? null : s.plays[team]!, words = wordsOf(s.cards[s.round]?.q ?? "");
  const builder = open && role === "build";
  return {
    players: s.players, teams: s.teams, out: s.out, gone: s.gone, round: s.round, phase: s.phase, phaseAt: s.phaseAt,
    teamPoints: s.teamPoints, points: s.points, history: s.history, duo: s.duo, overtime: s.overtime, won: s.won, done: s.done, seed: 0,
    total: s.duo ? DUO_ROUNDS : MAX_ROUNDS, role, team: role === "watch" ? null : team,
    q: builder ? words : null,
    answer: builder ? s.cards[s.round]!.answers[0]! : null,
    shown: play && !play.voided && s.phase === "guess" && !s.done ? words.map((w, i) => (play.hidden.includes(i) ? null : w)) : null,
    hidden: builder && play ? play.hidden : [],
    stake: play && open && (role === "build" || s.phase === "guess") ? play.hidden.length : 0,
    myGuess: role === "guess" && open ? play!.guess?.text ?? null : null,
    locked: !open ? [] : liveTeams(s).flatMap((i) => (s.phase === "build" ? (s.plays[i]!.locked ? [builderOf(s, i)] : []) : s.plays[i]!.guess ? [s.plays[i]!.guess!.by] : [])),
  };
}
