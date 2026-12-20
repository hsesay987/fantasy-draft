// Dodge: a category comes up and everyone, the chosen player included, types one answer. The chosen player scores for
// every player who said the same thing; everyone else wants to dodge them. Exact matches are found here; close calls
// ("peperoni" for "pepperoni") wait for a short judge phase that the server feeds with `judged`, the way NPAT dig does.
// The same phase checks that answers belong to the category (`checked`): one that doesn't scores nothing.
// Pure: the server runs it for rooms.
import { categoryKey } from "../dodge/decks";
import { ANSWER_MAX, ANSWER_MS, ANSWER_SECONDS, JUDGE_MS, REVEAL_MS, WRITE_GRACE_MS, close, matchKey, sameThing } from "../dodge/rules";
import { addCalls, initDrinks, type DrinkCall, type DrinkState } from "../party/drinks";
import { has, own } from "../party/own";
import { shuffle } from "../rng";

/** "off": the answer does not belong to the category. */
export type DodgeStatus = "chosen" | "match" | "dodge" | "off" | "blank";

export type DodgeRound = {
  category: string;
  chosen: string;
  /** What each player typed, trimmed; "" is a blank. */
  answers: Record<string, string>;
  status: Record<string, DodgeStatus>;
  /** Matches the judge called (close, not exact). */
  judged: string[];
  /** The chosen player's own answer does not belong to the category, so nobody is paid or charged for matching it. */
  chosenOff?: true;
  /** The judge was down, slow or skipped: every answer it did not reach counts, and only exact matches match. */
  unchecked?: true;
  gained: Record<string, number>;
};

/**
 * The round being judged: answers frozen at the close, exact matches found, close calls (`pending`) and answers that may
 * not belong to the category (`fitting`) waiting for a verdict, and the ones that don't (`off`).
 */
export type Closing = { answers: Record<string, string>; matched: string[]; judged: string[]; pending: string[]; fitting: string[]; off: string[] };

export type DodgeState = {
  players: string[];
  decks: string[];
  /** One category per round, dealt at the start. */
  categories: string[];
  round: number;
  phase: "answer" | "judge" | "reveal";
  /** What each player has typed for the open round; cleared when it closes. */
  typed: Record<string, string>;
  locked: string[];
  closing: Closing | null;
  points: Record<string, number>;
  history: DodgeRound[];
  /** Players who left (from `settle`): not waited for, blank from then on, and their rounds as chosen are skipped. */
  gone: string[];
  phaseAt: number;
  startedAt: number;
  done: boolean;
  seed: number;
  drinks?: DrinkState;
  /** How long a round's answers stay open. Missing means ANSWER_MS. */
  answerMs?: number;
};

/**
 * What a seat is sent: see `redactFor`. `number` and `total` count only rounds that are played, so a round skipped for
 * a player who left never makes the count jump. `typedCount` is how many have typed.
 */
export type DodgeView = DodgeState & { number: number; total: number; typedCount: number };

export type DodgeVerdict = { player: string; same: boolean };
export type FitVerdict = { player: string; fits: boolean };

export const chosen = (s: Pick<DodgeState, "players" | "round">): string => s.players[s.round % s.players.length]!;

/** How long this game's answers stay open. */
export const answerMsOf = (s: Pick<DodgeState, "answerMs">): number => s.answerMs ?? ANSWER_MS;

export function init(o: { players: string[]; decks: string[]; categories: string[]; laps: number; avoid?: string[]; drinking?: boolean; seed: number; now: number; seconds?: number }): DodgeState {
  const laps = Math.max(1, Math.min(3, Math.floor(Number.isFinite(o.laps) ? o.laps : 1)));
  const rounds = o.players.length * laps;
  const avoid = new Set(o.avoid ?? []);
  const unique = [...new Set(o.categories)];
  // Unseen categories first, then seen ones; a short deck goes round again in a new order.
  const [fresh, s1] = shuffle(unique.filter((c) => !avoid.has(categoryKey(c))), o.seed);
  const [seen, s2] = shuffle(unique.filter((c) => avoid.has(categoryKey(c))), s1);
  let seed = s2;
  let categories = [...fresh, ...seen];
  while (categories.length && categories.length < rounds) {
    const [more, s3] = shuffle(unique, seed);
    seed = s3;
    categories = [...categories, ...more];
  }
  categories = categories.slice(0, rounds);
  return {
    players: o.players, decks: o.decks, categories, round: 0, phase: "answer", typed: {}, locked: [], closing: null,
    points: Object.fromEntries(o.players.map((p) => [p, 0])), history: [], gone: [], phaseAt: o.now, startedAt: o.now,
    done: categories.length === 0, seed, ...(o.drinking ? { drinks: initDrinks(o.players) } : {}),
    ...(o.seconds !== undefined && o.seconds !== ANSWER_MS / 1000 && (ANSWER_SECONDS as readonly number[]).includes(o.seconds) ? { answerMs: o.seconds * 1000 } : {}),
  };
}

const here = (s: DodgeState) => s.players.filter((p) => !s.gone.includes(p));
const answering = (s: DodgeState, now: number) => !s.done && s.phase === "answer" && now - s.phaseAt < answerMsOf(s) + WRITE_GRACE_MS;

/** Saves (or replaces) a player's answer. Refused outside the answer phase, after locking, or if too long or not text. */
export function answer(s: DodgeState, by: string, text: unknown, now: number): DodgeState {
  if (!answering(s, now) || !s.players.includes(by) || s.locked.includes(by)) return s;
  if (typeof text !== "string" || text.length > ANSWER_MAX) return s;
  return { ...s, typed: { ...s.typed, [by]: text } };
}

/** A player submits early. The round closes once everyone still here has. */
export function lock(s: DodgeState, by: string, now: number): DodgeState {
  if (!answering(s, now) || !s.players.includes(by) || s.locked.includes(by)) return s;
  const t = { ...s, locked: [...s.locked, by] };
  return allLocked(t) ? close_(t, now) : t;
}

const allLocked = (s: DodgeState) => here(s).length > 0 && here(s).every((p) => s.locked.includes(p));

/** Answers freeze; exact matches with the chosen player count now. Close calls and every different answer go to the judge. */
function close_(s: DodgeState, now: number): DodgeState {
  const c = chosen(s);
  const answers = Object.fromEntries(s.players.map((p) => [p, s.gone.includes(p) ? "" : (own(s.typed, p) ?? "").trim()]));
  const target = matchKey(answers[c]!);
  const others = s.players.filter((p) => p !== c && matchKey(answers[p]!));
  const matched = target ? others.filter((p) => matchKey(answers[p]!) === target || sameThing(answers[p]!, answers[c]!)) : [];
  const pending = target ? others.filter((p) => !matched.includes(p) && close(answers[p]!, answers[c]!)) : [];
  // A match says what the chosen player said, so the chosen answer's verdict covers it.
  const fitting = [...(target ? [c] : []), ...others.filter((p) => !matched.includes(p))];
  const t: DodgeState = { ...s, typed: {}, locked: [], closing: { answers, matched, judged: [], pending, fitting, off: [] } };
  return fitting.length ? { ...t, phase: "judge", phaseAt: now } : reveal(t, now);
}

/** The close calls still waiting for the judge. */
export function pendingPairs(s: DodgeState): { player: string; category: string; chosen: string; answer: string }[] {
  if (s.done || s.phase !== "judge" || !s.closing) return [];
  const c = s.closing;
  return c.pending.map((p) => ({ player: p, category: s.categories[s.round]!, chosen: c.answers[chosen(s)]!, answer: c.answers[p]! }));
}

/** The answers still waiting to hear whether they belong to the category. */
export function pendingFits(s: DodgeState): { player: string; category: string; answer: string }[] {
  if (s.done || s.phase !== "judge" || !s.closing) return [];
  const c = s.closing;
  return c.fitting.map((p) => ({ player: p, category: s.categories[s.round]!, answer: c.answers[p]! }));
}

/** Applies the verdicts on whether answers belong, and reveals once nothing is waiting. */
export function checked(s: DodgeState, verdicts: FitVerdict[], now: number): DodgeState {
  if (s.done || s.phase !== "judge" || !s.closing || !Array.isArray(verdicts)) return s;
  let c = s.closing;
  for (const v of verdicts) {
    if (!v || typeof v.player !== "string" || typeof v.fits !== "boolean" || !c.fitting.includes(v.player)) continue;
    c = { ...c, fitting: c.fitting.filter((p) => p !== v.player), ...(v.fits ? {} : { off: [...c.off, v.player] }) };
  }
  if (c === s.closing) return s;
  const t = { ...s, closing: c };
  return c.pending.length || c.fitting.length ? t : reveal(t, now);
}

/** Applies the judge's verdicts to the calls still pending, and reveals once nothing is waiting. */
export function judged(s: DodgeState, verdicts: DodgeVerdict[], now: number): DodgeState {
  if (s.done || s.phase !== "judge" || !s.closing || !Array.isArray(verdicts)) return s;
  let c = s.closing;
  for (const v of verdicts) {
    if (!v || typeof v.player !== "string" || typeof v.same !== "boolean" || !c.pending.includes(v.player)) continue;
    c = { ...c, pending: c.pending.filter((p) => p !== v.player), ...(v.same ? { matched: [...c.matched, v.player], judged: [...c.judged, v.player] } : {}) };
  }
  if (c === s.closing) return s;
  const t = { ...s, closing: c };
  return c.pending.length || c.fitting.length ? t : reveal(t, now);
}

/**
 * Scores the round, pours a sip for each matcher and shows the reveal. Close calls still pending are dodges, and answers
 * nobody checked count.
 */
function reveal(s: DodgeState, now: number): DodgeState {
  const c = s.closing!;
  const who = chosen(s);
  const blank = (p: string) => !matchKey(c.answers[p]!);
  const chosenOff = c.off.includes(who);
  const status: Record<string, DodgeStatus> = Object.fromEntries(s.players.map((p) => [p,
    p === who ? "chosen" : blank(p) ? "blank" : c.matched.includes(p) ? (chosenOff ? "off" : "match") : c.off.includes(p) ? "off" : "dodge"]));
  const matches = s.players.filter((p) => status[p] === "match");
  const gained: Record<string, number> = Object.fromEntries(s.players.map((p) => [p,
    p === who ? matches.length : status[p] === "match" ? -1 : status[p] === "dodge" ? 1 : 0]));
  const round: DodgeRound = {
    category: s.categories[s.round]!, chosen: who, answers: c.answers, status, judged: c.judged, gained,
    ...(chosenOff ? { chosenOff: true as const } : {}),
    ...(c.pending.length || c.fitting.length ? { unchecked: true as const } : {}),
  };
  const points = Object.fromEntries(s.players.map((p) => [p, (own(s.points, p) ?? 0) + gained[p]!]));
  const calls: DrinkCall[] = matches.map((p) => ({ to: p, sips: 1, reason: `You said what ${who} said` }));
  const drinks = s.drinks ? addCalls(s.drinks, calls, s.players) : undefined;
  return { ...s, phase: "reveal", closing: null, points, history: [...s.history, round], ...(drinks ? { drinks } : {}), phaseAt: now };
}

/** The next round, skipping any whose chosen player has left; done after the last. */
function advance(s: DodgeState, now: number): DodgeState {
  let round = s.round + 1;
  while (round < s.categories.length && s.gone.includes(chosen({ players: s.players, round }))) round++;
  if (round >= s.categories.length) return { ...s, typed: {}, locked: [], done: true, phaseAt: now };
  return { ...s, round, phase: "answer", typed: {}, locked: [], closing: null, phaseAt: now };
}

/** Host skip: closes the answers, ends the judge with what it has said so far, or ends the reveal. */
export function next(s: DodgeState, now: number): DodgeState {
  if (s.done) return s;
  if (s.phase === "answer") return close_(s, now);
  if (s.phase === "judge") return reveal(s, now);
  return advance(s, now);
}

/** Clocks, one step per call. Deadlines are inclusive. */
export function tick(s: DodgeState, now: number): DodgeState {
  if (s.done) return s;
  const t = now - s.phaseAt;
  if (s.phase === "answer") return t >= answerMsOf(s) + WRITE_GRACE_MS ? close_(s, now) : s;
  if (s.phase === "judge") return t >= JUDGE_MS ? reveal(s, now) : s;
  return t >= REVEAL_MS ? advance(s, now) : s;
}

/** Records who has left, then skips a round whose chosen player has gone or closes one only waiting on them. */
export function settle(s: DodgeState, gone: string[], now: number): DodgeState {
  if (s.done) return s;
  const g = s.players.filter((p) => gone.includes(p));
  const t = g.length === s.gone.length && g.every((p) => s.gone.includes(p)) ? s : { ...s, gone: g };
  if (t.phase !== "answer") return t;
  if (t.gone.includes(chosen(t))) return advance(t, now);
  return allLocked(t) ? close_(t, now) : t;
}

/** This round's number and the round count, leaving out rounds skipped (or to be skipped) for players who left. */
export function progress(s: DodgeState): { number: number; total: number } {
  const played = s.history.length;
  const open = !s.done && s.phase !== "reveal" ? 1 : 0;
  let ahead = 0;
  for (let r = s.round + 1; r < s.categories.length && !s.done; r++) if (!s.gone.includes(chosen({ players: s.players, round: r }))) ahead++;
  return { number: Math.max(1, played + open), total: Math.max(1, played + open + ahead) };
}

/** Top points; ties share. */
export function winners(s: DodgeState): string[] {
  const pts = (p: string) => own(s.points, p) ?? 0;
  const top = Math.max(...s.players.map(pts));
  return s.players.filter((p) => pts(p) === top);
}

/** The categories played, for the room's `seen` list. */
export function seenKeys(s: DodgeState): string[] {
  return s.history.map((h) => categoryKey(h.category));
}

/**
 * What one seat may see. Never the seed, and never categories still to come. While answering, only `me`'s own typing
 * (nothing for a screen) plus how many players have typed. While judging, no answers: they flip at the reveal.
 */
export function redactFor(s: DodgeState, me: string | null): DodgeView {
  const open = s.done;
  const asking = !s.done && s.phase === "answer";
  const typed = asking && me !== null && has(s.typed, me) ? { [me]: s.typed[me]! } : {};
  const typedCount = asking ? Object.values(s.typed).filter((t) => matchKey(t)).length : 0;
  return {
    ...s, seed: 0, typed, typedCount, ...progress(s),
    categories: open ? s.categories : s.categories.slice(0, s.round + 1),
    closing: null,
  };
}
