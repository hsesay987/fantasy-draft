// Top Rung for a room: everyone climbs the same twelve-rung ladder at once, one shared question per rung, each on their
// own phone. A right answer moves you up a rung. A wrong one (or no answer in time) costs a life: with lives left you
// keep climbing on the points you had, and on your last life it drops you to your last ledge and you watch the rest; walking away banks what you have. Three lifelines each, once each: Cut Two, Crowd Poll (the room's
// real picks once enough have answered) and Swap (a spare question of the same tier, for you alone). Picks and the
// answer stay hidden until everyone still climbing has picked or the timer runs out.
import { own } from "../party/own";
import { cutTwoOf, ledgePoints, PER_TIER, pointsAt, soloPoll, tierOf, toPercents, type Lifeline } from "../toprung/ladder";
import { tierPools, type TierQuestion } from "../trivia/tiers";
import type { TriviaCategory } from "../trivia/types";

export const ANSWER_MS = 20_000, REVEAL_MS = 6_000, POLL_MIN = 3, BANK_CATEGORIES = 8;

export type Climber = {
  status: "climbing" | "fell" | "walked" | "top";
  used: Lifeline[];
  /** Options Cut Two took off this player's question on this rung. */
  hidden: string[];
  poll: Record<string, number> | null;
  /** On this rung. */
  swapped: boolean;
  /** This rung. */
  pick: string | null;
  /** Misses left before a fall. Missing on older games, which means one. */
  lives?: number;
};
export type TRState = {
  players: string[];
  topic: string;
  /** 1-based, shared. When the climb ends it stays on the last rung played. */
  rung: number;
  /** Index rung - 1. Never sent to a seat. */
  questions: TierQuestion[];
  /** Index rung - 1: the question Swap brings in on that rung. Never sent to a seat. */
  spares: (TierQuestion | null)[];
  climbers: Record<string, Climber>;
  points: Record<string, number>;
  phase: "ask" | "reveal";
  phaseAt: number;
  startedAt: number;
  done: boolean;
  seed: number;
  history: { rung: number; answer: string; spareAnswer?: string; picks: Record<string, string | null>; fell: string[]; walked: string[]; /** Missed with a life to spare. */ missed?: string[] }[];
};
export type TRView = Omit<TRState, "questions" | "spares"> & {
  /** `me`'s question on this rung (answer "" while asking). */
  question: TierQuestion | null;
  total: number;
  answeredCount: number;
  /** This rung has a spare question for Swap. Says only that one exists, never its text. */
  swapReady: boolean;
};

const LIFELINES: Lifeline[] = ["cut", "poll", "swap"];
/** The lives a host can pick, and the most a climb allows. */
export const LIVES = [1, 3, 5] as const;
export const MAX_LIVES = 5;
export const livesOf = (n: unknown): number => { const v = Math.floor(Number(n)); return Number.isFinite(v) ? Math.max(1, Math.min(MAX_LIVES, v)) : 1; };
const fresh = (lives: number): Climber => ({ status: "climbing", used: [], hidden: [], poll: null, swapped: false, pick: null, lives });

/**
 * Questions drawn like the solo climb: tier pools, de-duplicated by text, four distinct options. Each tier gives three
 * rungs, then three spares for those rungs (a tier without three to spare gives none). A short ladder gets no spares,
 * since its rungs no longer match the tiers. Questions keyed `tr:<text>` in `avoid` (played already in this room) are left
 * out of a tier while it still has three others; a tier without three goes back to its whole pool, fresh ones first, so
 * a game always starts.
 */
export function init(o: { players: string[]; topic: string; categories: TriviaCategory[]; seed: number; now: number; avoid?: string[]; lives?: number }): TRState {
  const seed = Number.isFinite(o.seed) ? o.seed | 0 : 0;
  const seen = new Set<string>();
  const avoid = new Set(o.avoid ?? []);
  const usable = tierPools(o.categories, seed).map((pool) => pool.filter((q) => {
    if (seen.has(q.q) || q.options.length !== 4 || new Set(q.options).size !== 4) return false;
    seen.add(q.q);
    return true;
  })).map((pool) => {
    const unseen = pool.filter((q) => !avoid.has(`tr:${q.q}`));
    return unseen.length >= PER_TIER ? unseen : [...unseen, ...pool.filter((q) => avoid.has(`tr:${q.q}`))];
  });
  const questions = usable.flatMap((pool) => pool.slice(0, PER_TIER));
  const full = questions.length === PER_TIER * usable.length;
  // A tier has spares only if it can spare one for each of its rungs, so either every player on a tier's rung can swap or none can.
  const spares = questions.map((_, i) => {
    const pool = usable[tierOf(i + 1)]!;
    return full && pool.length >= 2 * PER_TIER ? pool[PER_TIER + (i % PER_TIER)]! : null;
  });
  return {
    players: o.players, topic: o.topic, rung: 1, questions, spares,
    climbers: Object.fromEntries(o.players.map((p) => [p, fresh(livesOf(o.lives ?? 1))])),
    points: Object.fromEntries(o.players.map((p) => [p, 0])),
    phase: "ask", phaseAt: o.now, startedAt: o.now, done: questions.length === 0, seed, history: [],
  };
}

const climberOf = (s: TRState, p: string): Climber | undefined => (s.players.includes(p) ? own(s.climbers, p) : undefined);
const climbing = (s: TRState) => s.players.filter((p) => climberOf(s, p)?.status === "climbing");
/** The question `p` is answering on this rung: the spare if they swapped. */
const questionOf = (s: TRState, c: Climber): TierQuestion => (c.swapped ? s.spares[s.rung - 1]! : s.questions[s.rung - 1]!);

/** `by`, if they may act on this rung now: climbing, asking, before the deadline and before a pick. */
function open(s: TRState, by: string, now: number): Climber | null {
  if (s.done || s.phase !== "ask" || now >= s.phaseAt + ANSWER_MS) return null;
  const c = climberOf(s, by);
  return c && c.status === "climbing" && c.pick === null ? c : null;
}

const withClimber = (s: TRState, by: string, c: Climber): TRState => ({ ...s, climbers: { ...s.climbers, [by]: c } });

/** Closes the rung once everyone still climbing has picked. */
const closeIfAll = (s: TRState, now: number): TRState => (climbing(s).every((p) => s.climbers[p]!.pick !== null) ? close(s, now) : s);

export function answer(s: TRState, by: string, choice: unknown, now: number): TRState {
  const c = open(s, by, now);
  if (!c || typeof choice !== "string") return s;
  const q = questionOf(s, c);
  if (!q.options.includes(choice) || c.hidden.includes(choice)) return s;
  return closeIfAll(withClimber(s, by, { ...c, pick: choice }), now);
}

const walkOne = (s: TRState, by: string, c: Climber): TRState =>
  ({ ...withClimber(s, by, { ...c, status: "walked" }), points: { ...s.points, [by]: pointsAt(s.rung - 1) } });

/** Banks the rungs already cleared. Only while asking and before a pick. */
export function walk(s: TRState, by: string, now: number): TRState {
  const c = open(s, by, now);
  return c ? closeIfAll(walkOne(s, by, c), now) : s;
}

/** A small, stable hash of a player's name, so each player's draws differ. */
function hashName(p: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 0x01000193);
  return h | 0;
}
/** A seed for one lifeline of one player on one rung: it depends on nothing but the climb, the rung and the player. */
const drawSeed = (s: TRState, by: string, salt: number) => (s.seed ^ Math.imul(s.rung, 0x9e3779b1) ^ hashName(by) ^ salt) | 0;

export function lifeline(s: TRState, by: string, kind: unknown, now: number): TRState {
  const c = open(s, by, now);
  if (!c || typeof kind !== "string" || !LIFELINES.includes(kind as Lifeline) || c.used.includes(kind as Lifeline)) return s;
  const used = [...c.used, kind as Lifeline];
  if (kind === "swap") {
    if (!s.spares[s.rung - 1]) return s;
    return withClimber(s, by, { ...c, used, swapped: true, hidden: [], poll: null });
  }
  const q = questionOf(s, c);
  if (kind === "cut") return withClimber(s, by, { ...c, used, hidden: cutTwoOf(q, drawSeed(s, by, 0x2f6e2b1)) });
  // Crowd Poll: the real picks of others on the same question, once there are enough of them; else the solo poll.
  const shown = q.options.filter((o) => !c.hidden.includes(o));
  const picks = s.players
    .filter((p) => p !== by)
    .map((p) => climberOf(s, p))
    .filter((o): o is Climber => !!o && o.pick !== null && o.swapped === c.swapped && shown.includes(o.pick))
    .map((o) => o.pick!);
  const poll = picks.length >= POLL_MIN
    ? toPercents(shown.map((o) => [o, picks.filter((p) => p === o).length]))
    : soloPoll(q, s.rung, c.hidden, drawSeed(s, by, 0x51ed270));
  return withClimber(s, by, { ...c, used, poll });
}

/** Scores the rung: no pick counts as wrong. */
function close(s: TRState, now: number): TRState {
  const climbers = { ...s.climbers };
  const points = { ...s.points };
  const picks: Record<string, string | null> = {};
  const fell: string[] = [];
  const missed: string[] = [];
  for (const p of climbing(s)) {
    const c = s.climbers[p]!;
    picks[p] = c.pick;
    if (c.pick !== null && c.pick === questionOf(s, c).answer) {
      points[p] = pointsAt(s.rung);
      if (s.rung === s.questions.length) climbers[p] = { ...c, status: "top" };
    } else if ((c.lives ?? 1) > 1) {
      climbers[p] = { ...c, lives: (c.lives ?? 1) - 1 };
      missed.push(p);
    } else {
      points[p] = ledgePoints(s.rung - 1);
      climbers[p] = { ...c, status: "fell", lives: 0 };
      fell.push(p);
    }
  }
  const before = new Set(s.history.flatMap((h) => h.walked));
  const walked = s.players.filter((p) => own(s.climbers, p)?.status === "walked" && !before.has(p));
  const spare = s.spares[s.rung - 1];
  const swapped = spare && s.players.some((p) => own(s.climbers, p)?.swapped);
  const entry = { rung: s.rung, answer: s.questions[s.rung - 1]!.answer, ...(swapped ? { spareAnswer: spare.answer } : {}), picks, fell, walked, ...(missed.length ? { missed } : {}) };
  return { ...s, climbers, points, phase: "reveal", phaseAt: now, history: [...s.history, entry] };
}

function advance(s: TRState, now: number): TRState {
  if (climbing(s).length === 0 || s.rung >= s.questions.length) return { ...s, done: true, phaseAt: now };
  const climbers = Object.fromEntries(Object.entries(s.climbers).map(([p, c]) => [p, { ...c, pick: null, hidden: [], poll: null, swapped: false }]));
  return { ...s, rung: s.rung + 1, phase: "ask", phaseAt: now, climbers };
}

/** Ends a reveal early. In a room only the host can (the server checks). */
export function next(s: TRState, now: number): TRState {
  return s.done || s.phase !== "reveal" ? s : advance(s, now);
}

/** Clocks: an unfinished rung closes when time is up; a reveal moves on. */
export function tick(s: TRState, now: number): TRState {
  if (s.done) return s;
  if (s.phase === "ask" && now >= s.phaseAt + ANSWER_MS) return close(s, now);
  if (s.phase === "reveal" && now >= s.phaseAt + REVEAL_MS) return advance(s, now);
  return s;
}

/**
 * Players in `gone` who are still climbing without a pick walk away; the rung closes if everyone left has picked. Past the
 * deadline the rung closes first, so a leaver who ran out of time falls like anyone else.
 */
export function settle(s: TRState, gone: string[], now: number): TRState {
  if (!s.done && s.phase === "ask" && now >= s.phaseAt + ANSWER_MS) return tick(s, now);
  if (s.done || s.phase !== "ask") return s;
  let out = s;
  for (const p of gone) {
    const c = climberOf(out, p);
    if (c && c.status === "climbing" && c.pick === null) out = walkOne(out, p, c);
  }
  return out === s ? s : closeIfAll(out, now);
}

/**
 * What one seat may see. Future questions, spares and the seed are never sent. While asking, `question` is `me`'s own (their
 * spare if they swapped, the shared one for a watcher or the screen) with no answer, and every other climber's pick,
 * cut and poll is blanked, since those would give away the answer or a spare's options.
 */
export function redactFor(s: TRState, me: string | null): TRView {
  const { questions, spares } = s;
  const rest: Omit<TRState, "questions" | "spares"> & Partial<Pick<TRState, "questions" | "spares">> = { ...s };
  delete rest.questions;
  delete rest.spares;
  const asking = !s.done && s.phase === "ask";
  const mine = me !== null ? climberOf(s, me) : undefined;
  const q = questions.length ? (mine ? questionOf(s, mine) : questions[s.rung - 1]!) : null;
  const climbers = asking
    ? Object.fromEntries(Object.entries(s.climbers).map(([p, c]) => [p, p === me ? c : { ...c, pick: null, hidden: [], poll: null }]))
    : s.climbers;
  const answeredCount = climbing(s).filter((p) => s.climbers[p]!.pick !== null).length;
  // The seed is kept back: with the topic's bank it would rebuild every later question and spare.
  return { ...rest, seed: 0, climbers, question: q && asking ? { ...q, answer: "" } : q, total: questions.length, answeredCount, swapReady: !!spares[s.rung - 1] };
}

/** Highest points first; tied players share a place. */
export function ranked(s: TRState): { name: string; points: number; place: number; status: Climber["status"] }[] {
  const pts = (p: string) => own(s.points, p) ?? 0;
  return [...s.players]
    .sort((a, b) => pts(b) - pts(a))
    .map((name) => ({ name, points: pts(name), place: 1 + s.players.filter((p) => pts(p) > pts(name)).length, status: own(s.climbers, name)!.status }));
}

/** `tr:<question text>` for each rung asked so far, and each spare someone swapped in: what a later game should avoid. */
export function seenKeys(s: TRState): string[] {
  const asked = s.questions.slice(0, s.rung).map((q) => q.q);
  const swappedNow = s.players.some((p) => own(s.climbers, p)?.swapped);
  const spares = s.spares.filter((q, i) => q && (s.history.some((h) => h.rung === i + 1 && h.spareAnswer !== undefined) || (i === s.rung - 1 && swappedNow)));
  return [...new Set([...asked, ...spares.map((q) => q!.q)])].map((t) => `tr:${t}`);
}
