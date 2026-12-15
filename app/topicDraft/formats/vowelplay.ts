// Vowel Play: a topic's names with the vowels taken out. Players name each one from the letters left.
// This file is pure: the server runs it for rooms and the browser runs it for solo.
// "first": the first correct guess takes the word. "all": everyone races the same word, faster is worth more.
import { shuffle } from "../rng";
import { addCalls, initDrinks, type DrinkCall, type DrinkState } from "../party/drinks";
import { matches, toPuzzle } from "../party/vowelText";
import { namesFor } from "../party/vowelSource";
import { closestAnswer } from "../spelling";

export const GUESS_MS = 20_000, SPEAK_MS = 5_000, JUDGE_MS = 6_000, REVEAL_MS = 3_000, REVEAL_ALL_MS = 5_000, DUEL_WORDS = 30, DUEL_LEAD = 5;

export type VPMode = "first" | "duel" | "all";
export type VPAnswer = "voice" | "type";
/** `also` holds the other names in the topic with the same puzzle. */
export type VPWord = { name: string; puzzle: string; also: string[]; /** The vowel topic this name came from: the only hint players get, so it may show before the reveal. */ topic?: string };
/** `lost`: First correct only, the point a wrong buzz actually cost (0 when the buzzer had none). */
export type VPHistory = { name: string; puzzle: string; winner: string | null; wrongBuzz?: string; lost?: number; gotMs: Record<string, number> };
/** A judge's verdict. "voted" only appears in what a seat is sent: another judge's mark, hidden until the reveal. */
export type VPMark = "right" | "wrong" | "voted";

export type VPState = {
  players: string[];
  topic: string;
  mode: VPMode;
  answer: VPAnswer;
  words: VPWord[];
  total: number;
  round: number;
  phase: "guess" | "speak" | "judge" | "reveal";
  points: Record<string, number>;
  /** Head to head: positive is towards players[0]. */
  rope: number;
  buzzer: string | null;
  /** Voice: how long after the word appeared the buzz reached the server, in ms. Kept until the next word. */
  buzzMs: number | null;
  marks: Record<string, VPMark>;
  /** Milliseconds from the start of this word to each player's right answer. */
  gotMs: Record<string, number>;
  gaveUp: string[];
  /** Players who have had a spelling suggestion for this word: one each, so nobody can fish for it. */
  hinted?: string[];
  history: VPHistory[];
  phaseAt: number;
  startedAt: number;
  done: boolean;
  forfeit: string | null;
  seed: number;
  drinks?: DrinkState;
};

const has = <T>(r: Record<string, T>, k: string): boolean => Object.hasOwn(r, k);

/** 100 for the first 2 seconds, falling evenly to 10 at 20 seconds. */
export function speedPoints(ms: number): number {
  if (!(ms > 2000)) return 100;
  if (ms >= GUESS_MS) return 10;
  return Math.round(100 - (90 * (ms - 2000)) / (GUESS_MS - 2000));
}

export function init(o: { players: string[]; topic: string; mode: VPMode; answer: VPAnswer; count: number; avoid?: string[]; drinking?: boolean; seed: number; now: number; topics?: string[] }): VPState {
  // Several topics pool their names; a name in more than one belongs to the first.
  const owner = new Map<string, string>();
  for (const t of o.topics?.length ? o.topics : [o.topic]) for (const n of namesFor(t)) if (!owner.has(n)) owner.set(n, t);
  const names = [...owner.keys()];
  const avoid = new Set(o.avoid ?? []);
  // Unseen names first; if there are too few, seen ones fill the rest.
  const [fresh, s1] = shuffle(names.filter((n) => !avoid.has(n)), o.seed);
  const [seen, seed] = shuffle(names.filter((n) => avoid.has(n)), s1);
  const want = o.mode === "duel" ? DUEL_WORDS : o.count;
  const byPuzzle = new Map<string, string[]>();
  for (const n of names) byPuzzle.set(toPuzzle(n), [...(byPuzzle.get(toPuzzle(n)) ?? []), n]);
  const words: VPWord[] = [...fresh, ...seen].slice(0, Math.max(0, want)).map((name) => {
    const puzzle = toPuzzle(name);
    return { name, puzzle, also: byPuzzle.get(puzzle)!.filter((n) => n !== name), topic: owner.get(name)! };
  });
  return {
    players: o.players, topic: o.topic, mode: o.mode, answer: o.answer, words, total: words.length, round: 0, phase: "guess",
    points: Object.fromEntries(o.players.map((p) => [p, 0])), rope: 0, buzzer: null, buzzMs: null, marks: {}, gotMs: {}, gaveUp: [],
    history: [], phaseAt: o.now, startedAt: o.now, done: words.length === 0, forfeit: null, seed,
    ...(o.drinking ? { drinks: initDrinks(o.players) } : {}),
  };
}

const revealMs = (s: VPState) => (s.mode === "all" && s.players.length > 1 ? REVEAL_ALL_MS : REVEAL_MS);

function drinkCalls(s: VPState, gone: string[]): DrinkCall[] {
  const calls: DrinkCall[] = [];
  const got = Object.entries(s.gotMs);
  if (got.length >= 2) {
    const slowest = got.reduce((a, b) => (b[1] > a[1] ? b : a));
    calls.push({ to: slowest[0], sips: 1, reason: "Slowest to crack it" });
  }
  for (const p of s.players) if (!has(s.gotMs, p) && !gone.includes(p)) calls.push({ to: p, sips: 1, reason: "Missed the word" });
  return calls;
}

/** Closes the word: records it, hands out drinks (everyone-competes, or a wrong buzz in first correct) and starts the reveal. */
function finish(s: VPState, now: number, o: { wrongBuzz?: string; lost?: number; gone?: string[] } = {}): VPState {
  const w = s.words[s.round]!;
  const got = Object.entries(s.gotMs);
  const winner = got.length ? got.reduce((a, b) => (b[1] < a[1] ? b : a))[0] : null;
  const h: VPHistory = { name: w.name, puzzle: w.puzzle, winner, ...(o.wrongBuzz ? { wrongBuzz: o.wrongBuzz } : {}), ...(o.lost !== undefined ? { lost: o.lost } : {}), gotMs: s.gotMs };
  // Everyone-competes: slowest and misses. First correct (buzz): only a buzz judged wrong costs a sip. Head to head never drinks.
  const drinks = !s.drinks ? s.drinks
    : s.mode === "all" ? addCalls(s.drinks, drinkCalls(s, o.gone ?? []), s.players)
    : s.mode === "first" && o.wrongBuzz ? addCalls(s.drinks, [{ to: o.wrongBuzz, sips: 1, reason: "Wrong buzz" }], s.players)
    : s.drinks;
  return { ...s, phase: "reveal", history: [...s.history, h], ...(drinks ? { drinks } : {}), phaseAt: now };
}

function advance(s: VPState, now: number): VPState {
  const round = s.round + 1;
  if (round >= s.total) return { ...s, done: true, phaseAt: now };
  return { ...s, round, phase: "guess", buzzer: null, buzzMs: null, marks: {}, gotMs: {}, gaveUp: [], hinted: [], phaseAt: now };
}

const allIn = (s: VPState, gone: string[] = []) => s.players.every((p) => gone.includes(p) || has(s.gotMs, p) || s.gaveUp.includes(p));

/** Head to head: moves the rope one step towards `to` and ends the game at a lead of DUEL_LEAD. */
function pull(s: VPState, to: string): VPState {
  const rope = s.rope + (to === s.players[0] ? 1 : -1);
  return { ...s, rope, done: s.done || Math.abs(rope) >= DUEL_LEAD };
}

/** The word was named by `by`: 1 point (first), or a step of the rope (head to head). */
function won(s: VPState, by: string, ms: number, now: number): VPState {
  const gotMs = { ...s.gotMs, [by]: ms };
  if (s.mode === "duel") return finish(pull({ ...s, gotMs }, by), now);
  return finish({ ...s, gotMs, points: { ...s.points, [by]: (s.points[by] ?? 0) + 1 } }, now);
}

const canGuess = (s: VPState, by: string, now: number) =>
  !s.done && s.phase === "guess" && s.answer === "type" && s.players.includes(by) && !has(s.gotMs, by) && !s.gaveUp.includes(by) && now - s.phaseAt < GUESS_MS;
const named = (w: VPWord, text: string) => [w.name, ...w.also].some((n) => matches(text, n));

/** The name a wrong typed guess was close to, if this player has had no suggestion for this word. */
export function nearMiss(s: VPState, by: string, text: string, now: number): string | null {
  if (!canGuess(s, by, now) || typeof text !== "string" || s.hinted?.includes(by)) return null;
  const w = s.words[s.round]!;
  return named(w, text) ? null : closestAnswer(text, [w.name, ...w.also]);
}

/** A typed guess. A wrong one returns the same object so a room sends nothing; a near miss only notes its suggestion. */
export function guess(s: VPState, by: string, text: string, now: number): VPState {
  if (!canGuess(s, by, now)) return s;
  const ms = Math.max(0, now - s.phaseAt);
  const w = s.words[s.round]!;
  if (nearMiss(s, by, text, now)) return { ...s, hinted: [...(s.hinted ?? []), by] };
  if (typeof text !== "string" || !named(w, text)) return s;
  if (s.mode !== "all") return won(s, by, ms, now);
  const gotMs = { ...s.gotMs, [by]: ms };
  const next = { ...s, gotMs, points: { ...s.points, [by]: (s.points[by] ?? 0) + speedPoints(ms) } };
  return allIn(next) ? finish(next, now) : next;
}

/** Everyone-competes only: stop trying this word. */
export function giveUp(s: VPState, by: string, now: number): VPState {
  if (s.done || s.mode !== "all" || s.phase !== "guess" || !s.players.includes(by) || has(s.gotMs, by) || s.gaveUp.includes(by)) return s;
  const next = { ...s, gaveUp: [...s.gaveUp, by] };
  return allIn(next) ? finish(next, now) : next;
}

/** Voice: the first to buzz gets to speak. */
export function buzz(s: VPState, by: string, now: number): VPState {
  if (s.done || s.phase !== "guess" || s.answer !== "voice" || s.mode === "all" || s.buzzer !== null || !s.players.includes(by) || now - s.phaseAt >= GUESS_MS) return s;
  return { ...s, phase: "speak", buzzer: by, buzzMs: Math.max(0, now - s.phaseAt), phaseAt: now };
}

/** Voice: the buzzer has said it, so the name goes to the judges. */
export function spoke(s: VPState, by: string, now: number): VPState {
  if (s.done || s.phase !== "speak" || by !== s.buzzer) return s;
  return { ...s, phase: "judge", marks: {}, phaseAt: now };
}

const judges = (s: VPState, gone: string[] = []) => s.players.filter((p) => p !== s.buzzer && !gone.includes(p));

/** Settles the speaker's word from the marks of `from`: more wrong than right is wrong; a tie or none is right. */
function resolve(s: VPState, from: string[], now: number, gone: string[] = []): VPState {
  const by = s.buzzer!;
  const votes = from.filter((p) => has(s.marks, p)).map((p) => s.marks[p]);
  const wrong = votes.filter((v) => v === "wrong").length;
  if (wrong > votes.length - wrong) {
    if (s.mode === "duel") return finish(pull(s, s.players.find((p) => p !== by)!), now, { wrongBuzz: by, gone });
    const had = s.points[by] ?? 0;
    return finish({ ...s, points: { ...s.points, [by]: Math.max(0, had - 1) } }, now, { wrongBuzz: by, lost: had > 0 ? 1 : 0, gone });
  }
  return won(s, by, 0, now);
}

/** Voice: a judge's verdict. The speaker can't judge. In head to head the opponent's one mark decides. */
export function mark(s: VPState, by: string, verdict: "right" | "wrong", now: number): VPState {
  if (s.done || s.phase !== "judge" || by === s.buzzer || !s.players.includes(by) || has(s.marks, by) || (verdict !== "right" && verdict !== "wrong")) return s;
  const next = { ...s, marks: { ...s.marks, [by]: verdict } };
  return judges(next).every((p) => has(next.marks, p)) ? resolve(next, judges(next), now) : next;
}

/**
 * Closes what is waiting on people who left (`gone`): a departed buzzer's word ends with no point, departed judges are not
 * waited for (none left resolves to the speaker), and everyone-competes doesn't wait for them. Head to head with one player
 * left is over and the one left wins.
 */
export function settle(s: VPState, gone: string[], now: number): VPState {
  if (s.done) return s;
  const left = s.players.filter((p) => !gone.includes(p));
  if (s.mode === "duel" && left.length < 2) {
    return { ...s, done: true, forfeit: s.players.find((p) => gone.includes(p)) ?? null };
  }
  if ((s.phase === "speak" || s.phase === "judge") && s.buzzer !== null) {
    if (gone.includes(s.buzzer)) return finish(s, now, { gone });
    if (s.phase === "judge") {
      const here = judges(s, gone);
      return here.every((p) => has(s.marks, p)) ? resolve(s, here, now, gone) : s;
    }
  }
  // Everyone-competes: closes once everyone still here is in, or when the clock runs out, so nobody who left is called for a miss.
  if (s.phase === "guess" && s.mode === "all" && (allIn(s, gone) || now - s.phaseAt >= GUESS_MS)) return finish(s, now, { gone });
  return s;
}

/** Clocks: a word runs out, a speaker's time ends, judging ends, a reveal moves on. */
export function tick(s: VPState, now: number): VPState {
  if (s.done) return s;
  if (s.phase === "guess" && now - s.phaseAt >= GUESS_MS) return finish(s, now);
  if (s.phase === "speak" && now - s.phaseAt >= SPEAK_MS) return spoke(s, s.buzzer!, now);
  if (s.phase === "judge" && now - s.phaseAt >= JUDGE_MS) return resolve(s, judges(s), now);
  if (s.phase === "reveal" && now - s.phaseAt >= revealMs(s)) return advance(s, now);
  return s;
}

/** Most points; ties share. Head to head: whoever the rope is towards, both if level; a forfeit loses. */
export function winners(s: VPState): string[] {
  if (s.forfeit !== null) return s.players.filter((p) => p !== s.forfeit);
  if (s.mode === "duel") return s.rope > 0 ? [s.players[0]!] : s.rope < 0 ? [s.players[1]!] : [...s.players];
  const score = (p: string) => (has(s.points, p) ? s.points[p]! : 0);
  const top = Math.max(0, ...s.players.map(score));
  return s.players.filter((p) => score(p) === top);
}

/** What any seat may see. The current name stays secret until it is finished, except that the judges see it; later words never leave the server. Once done, only the words played go out. While judging, other seats' marks read only "voted". */
export function redactFor(s: VPState, me: string | null): VPState {
  // A head to head can end early (a lead, a forfeit): only the words that were finished go out, never the ones still to come or in play.
  if (s.done) return { ...s, words: s.words.slice(0, s.history.length), seed: 0 };
  const words = s.words.slice(0, s.round + 1).map((w, i) => (i === s.round && s.phase !== "reveal" && s.phase !== "judge" ? { ...w, name: "", also: [] } : w));
  // While judging, a seat sees its own mark and only that the others have voted, so nobody can follow the crowd.
  const marks = s.phase === "judge" ? Object.fromEntries(Object.keys(s.marks).map((p) => [p, p === me ? s.marks[p]! : ("voted" as const)])) : s.marks;
  // Who has had a suggestion is each seat's own business.
  const hinted = (s.hinted ?? []).filter((p) => p === me);
  return { ...s, words, marks, hinted, seed: 0 };
}

/** "2 of 3" for a finished word: who named it, out of the players still here plus anyone who named it before leaving. */
export function tally(players: string[], h: Pick<VPHistory, "gotMs">, gone: string[]): { got: number; of: number } {
  return { got: Object.keys(h.gotMs).length, of: players.filter((p) => !gone.includes(p) || has(h.gotMs, p)).length };
}
