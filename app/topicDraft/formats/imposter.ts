// Imposter: everyone but one player sees a secret pick from the topic. Players take turns giving a one-line clue
// that proves they know it without giving it away. The imposter bluffs. Then everyone votes on who the imposter is.
// With ending "guess" the imposter may name the secret at any point (right wins, wrong loses), and a caught
// imposter gets one last guess. With ending "vote" the vote alone decides it.
// What the imposter is dealt (`gets`): "hint" is a short hint about the secret; "decoy" is a different pick from the
// same topic and the imposter is not told (they think it is everyone's secret); "nothing" (older games) is no card.
// Question mode (`mode: "question"`) has no secret: each round everyone answers the same question with a number or a
// word, except the imposter, who gets a different question and is not told. The answers are read out next to the real
// question, the room talks it over (out loud, on a call or in person), and after the last round everyone votes.
import type { Item } from "../types";
import HINTS from "../party/imposterHints.json";
import { closestAnswer, fold as foldName } from "../spelling";
import { shuffle } from "../rng";
import { addCalls, initDrinks, type DrinkCall, type DrinkState } from "../party/drinks";
import { normalizeClue } from "../party/clueText";
import { has, own } from "../party/own";
import { cleanAnswer, type AskPair } from "../imposter/asks";

export type Ending = "guess" | "vote";
export type ImposterGets = "hint" | "decoy" | "nothing";
export type ImposterMode = "word" | "question";
export type ImposterPhase = "clue" | "answer" | "talk" | "vote" | "guess" | "done";
export const CLUE_MS = 60_000;
/** Question mode: time to answer, time to talk it over, and (with talking off) time to read the answers. */
export const ANSWER_MS = 60_000;
export const TALK_MS = 120_000;
export const READ_MS = 20_000;
export const VOTE_MS = 60_000;
export const GUESS_MS = 30_000;
export const OPTION_COUNT = 12;

export type ImposterState = {
  players: string[];
  /** The secret pick. Hidden from the imposter until the end (the server blanks it). */
  secret: string;
  secretId: string;
  topic: string;
  /** Set when several topics were picked: the one this round drew from (`topic` is its title). */
  topicId?: string;
  /** Every name in the topic: what a typed guess must match (and what suggestions come from). */
  options: string[];
  /** What the imposter was dealt. Missing on older games, which means "nothing". */
  gets?: ImposterGets;
  /** Hint mode: the imposter's hint. Only the imposter sees it until the end. */
  hint?: string;
  /** Decoy mode: the imposter's pick. The imposter sees it as their secret and is not told it differs. */
  decoy?: string;
  decoyId?: string;
  /** Hidden from everyone else until the end (the server blanks it). */
  imposter: string;
  /** "question" for question mode. Missing is the word game. */
  mode?: ImposterMode;
  /** Question mode: one pair a round. The server blanks what each phone may not see yet. */
  asks?: AskPair[];
  /** Question mode: each round's answers by player, "" for none. Others show "?" until the round is read out. */
  answers?: Record<string, string>[];
  /** Question mode: who is done talking this round. */
  ready?: string[];
  /** Question mode: talking it over is on (2 minutes) or off (20 seconds to read the answers). */
  talk?: boolean;
  order: string[];
  rounds: number;
  clues: { by: string; text: string }[];
  phase: ImposterPhase;
  ending: Ending;
  /** Who each player accused; others only see that someone has voted. */
  votes: Record<string, string>;
  caught: boolean | null;
  guess: string | null;
  winner: "imposter" | "crew" | null;
  points: Record<string, number>;
  drinks?: DrinkState;
  phaseAt: number;
  done: boolean;
  /** Walks back to the deal, so seats get 0 until the game is done. */
  seed: number;
  /** Public and stable for one game: what a sip card is keyed on. */
  startedAt: number;
};

const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** A clue may not contain the secret or any long word from its name (so "Spider" is out for Spider-Man). */
export function givesAway(clue: string, secret: string): boolean {
  const c = ` ${fold(clue)} `;
  const words = fold(secret).split(" ").filter((w) => w.length >= 4);
  return c.includes(` ${fold(secret)} `) || words.some((w) => c.includes(w));
}

export type ImposterTopic = { id: string; title: string; pool: Item[] };

const HINT_BANK = HINTS as Record<string, string[]>;

/** The hints a secret can deal: its written hints, then its archetype and team as a fallback, minus give-aways. */
export function hintsFor(item: Item): string[] {
  const written = HINT_BANK[item.id] ?? [];
  const fallback = [item.archetype, item.universe].filter((t) => t && t.trim());
  const ok = (h: string) => !givesAway(h, item.name);
  const good = written.filter(ok);
  return good.length ? good : fallback.filter(ok);
}

/** With `topics` (two or more) the game draws one of them at random, and the secret and its look-alikes all come from it. */
export function init(o: { players: string[]; pool: Item[]; topic: string; topics?: ImposterTopic[]; rounds: number; ending: Ending; gets?: ImposterGets; mode?: ImposterMode; asks?: AskPair[]; talk?: boolean; drinking?: boolean; seed: number; now: number }): ImposterState {
  if (o.mode === "question") return initAsk(o);
  let seed = o.seed;
  let pool = o.pool, topic = o.topic, topicId: string | undefined;
  if (o.topics && o.topics.length > 1) {
    const [picked, sp] = shuffle(o.topics, seed);
    seed = sp;
    pool = picked[0]!.pool;
    topic = picked[0]!.title;
    topicId = picked[0]!.id;
  }
  const [deck, s1] = shuffle(pool, seed);
  seed = s1;
  const secret = deck[0]!;
  // Look-alikes first (same universe or archetype), so the guess is not a giveaway.
  const near = deck.slice(1).filter((i) => i.universe === secret.universe || i.archetype === secret.archetype);
  const rest = deck.slice(1).filter((i) => !near.includes(i));
  const gets: ImposterGets = o.gets ?? "nothing";
  // A decoy is a look-alike (John Wall for Derrick Rose), so the imposter's clues sound close enough to pass.
  const decoy = gets === "decoy" ? near.find((i) => foldName(i.name) !== foldName(secret.name)) ?? rest[0] : undefined;
  const hints = gets === "hint" ? hintsFor(secret) : [];
  const [pickedHint, s2] = shuffle(hints, seed);
  seed = s2;
  const options = [...new Set(pool.map((i) => i.name))].sort((a, b) => a.localeCompare(b));
  const [order, s3] = shuffle(o.players, seed);
  seed = s3;
  const [who, s4] = shuffle(o.players, seed);
  seed = s4;
  const dealt = gets === "decoy" && decoy ? { gets, decoy: decoy.name, decoyId: decoy.id } : gets === "hint" && pickedHint[0] ? { gets, hint: pickedHint[0] } : { gets: "nothing" as const };
  return {
    players: o.players, secret: secret.name, secretId: secret.id, topic, ...(topicId ? { topicId } : {}), options, ...dealt, imposter: who[0]!,
    order, rounds: Math.max(1, Math.min(3, o.rounds)), clues: [], phase: "clue", ending: o.ending, votes: {}, caught: null, guess: null, winner: null,
    points: Object.fromEntries(o.players.map((p) => [p, 0])), ...(o.drinking ? { drinks: initDrinks(o.players) } : {}), phaseAt: o.now, done: false, seed, startedAt: o.now,
  };
}

/** Question mode: the pairs are shuffled and one is dealt a round. Questions always end on the vote. */
function initAsk(o: Parameters<typeof init>[0]): ImposterState {
  const rounds = Math.max(1, Math.min(3, o.rounds));
  const [asks, s1] = shuffle(o.asks ?? [], o.seed);
  const [order, s2] = shuffle(o.players, s1);
  const [who, s3] = shuffle(o.players, s2);
  return {
    players: o.players, secret: "", secretId: "", topic: o.topic, options: [], imposter: who[0]!, mode: "question", asks: asks.slice(0, rounds),
    answers: [{}], ready: [], talk: o.talk !== false, order, rounds: Math.min(rounds, asks.length), clues: [], phase: "answer", ending: "vote", votes: {},
    caught: null, guess: null, winner: null, points: Object.fromEntries(o.players.map((p) => [p, 0])), ...(o.drinking ? { drinks: initDrinks(o.players) } : {}),
    phaseAt: o.now, done: false, seed: s3, startedAt: o.now,
  };
}

const asking = (s: ImposterState) => s.mode === "question";
/** Question mode: the round being played (0-based). */
export const askRound = (s: ImposterState) => Math.max(0, (s.answers?.length ?? 1) - 1);
/** Question mode: how long the talk lasts. */
export const talkMs = (s: ImposterState) => (s.talk === false ? READ_MS : TALK_MS);

/** The answers are read out: a missing one is blank. */
function readOut(s: ImposterState, now: number): ImposterState {
  const r = askRound(s);
  const answers = [...s.answers!];
  answers[r] = Object.fromEntries(s.players.map((p) => [p, own(answers[r]!, p) ?? ""]));
  return { ...s, answers, ready: [], phase: "talk", phaseAt: now };
}

/** After the talk: the next question, or the vote after the last. */
function afterTalk(s: ImposterState, now: number): ImposterState {
  if (askRound(s) + 1 < s.rounds) return { ...s, answers: [...s.answers!, {}], ready: [], phase: "answer", phaseAt: now };
  return { ...s, ready: [], phase: "vote", phaseAt: now };
}

/** Question mode: one answer a player a round, a number or a word as the question asks. */
export function answer(s: ImposterState, by: string, text: unknown, now: number): ImposterState {
  if (!asking(s) || s.phase !== "answer" || !s.players.includes(by)) return s;
  const r = askRound(s);
  const round = s.answers![r]!;
  if (has(round, by)) return s;
  const clean = cleanAnswer(s.asks![r]!.kind, text);
  if (clean == null) return s;
  const answers = [...s.answers!];
  answers[r] = { ...round, [by]: clean };
  const next = { ...s, answers };
  return s.players.every((p) => has(answers[r]!, p)) ? readOut(next, now) : next;
}

/** Question mode: a player is done talking. When everyone is, the game moves on. */
export function ready(s: ImposterState, by: string, now: number): ImposterState {
  if (!asking(s) || s.phase !== "talk" || !s.players.includes(by) || s.ready?.includes(by)) return s;
  const next = { ...s, ready: [...(s.ready ?? []), by] };
  return s.players.every((p) => next.ready.includes(p)) ? afterTalk(next, now) : next;
}

/** Question mode: the host ends the talk. */
export const skipTalk = (s: ImposterState, now: number): ImposterState => (asking(s) && s.phase === "talk" ? afterTalk(s, now) : s);

export const turnPlayer = (s: ImposterState) => (s.phase === "clue" ? s.order[s.clues.length % s.order.length]! : null);
const totalClues = (s: ImposterState) => s.rounds * s.order.length;

/**
 * Sips at the end of the game: the imposter's call, then 1 for each crew member who voted wrong. Before any vote there
 * are no wrong voters. The imposter's own vote was a bluff, so it never counts as voting wrong.
 */
function drinkCalls(s: ImposterState, winner: "imposter" | "crew"): DrinkCall[] {
  const wrong = Object.entries(s.votes).filter(([by, t]) => by !== s.imposter && t !== s.imposter).map(([by]) => by);
  const imposter: DrinkCall = winner === "imposter" ? { to: s.imposter, sips: 3, reason: "Got away with it", handsOut: true } : { to: s.imposter, sips: 2, reason: "Unmasked at the ball" };
  return [imposter, ...wrong.map((p) => ({ to: p, sips: 1, reason: "Danced with the wrong suspect" }))];
}

function finish(s: ImposterState, winner: "imposter" | "crew", now: number, extra: Partial<ImposterState> = {}): ImposterState {
  const points = Object.fromEntries(s.players.map((p) => [p, winner === "imposter" ? (p === s.imposter ? 3 : 0) : p === s.imposter ? 0 : 2]));
  const drinks = s.drinks ? addCalls(s.drinks, drinkCalls(s, winner), s.players) : undefined;
  return { ...s, ...extra, phase: "done", winner, points, ...(drinks ? { drinks } : {}), phaseAt: now, done: true };
}

/** One clue on your turn. Empty text passes (used when the clock runs out). */
export function clue(s: ImposterState, by: string, text: string, now: number): ImposterState {
  if (s.phase !== "clue" || turnPlayer(s) !== by) return s;
  const t = normalizeClue(text);
  if (t && by !== s.imposter && givesAway(t, s.secret)) return s;
  if (t && by === s.imposter && s.decoy && givesAway(t, s.decoy)) return s; // the decoy's holder plays by the same rule

  if (t && s.clues.some((c) => fold(c.text) === fold(t))) return s; // no copying someone else's clue word for word
  const clues = [...s.clues, { by, text: t || "(passed)" }];
  return { ...s, clues, phase: clues.length >= totalClues(s) ? "vote" : "clue", phaseAt: now };
}

/** Everyone votes for who they think the imposter is (not themselves). The last vote settles it. */
export function accuse(s: ImposterState, by: string, target: string, now: number): ImposterState {
  if (s.phase !== "vote" || !s.players.includes(by) || by === target || !s.players.includes(target) || has(s.votes, by)) return s;
  const next = { ...s, votes: { ...s.votes, [by]: target } };
  return Object.keys(next.votes).length >= s.players.length ? tally(next, now) : next;
}

/** Count the votes. A clear top pick that is the imposter catches them; a tie or a wrong pick lets them escape. */
export function tally(s: ImposterState, now: number): ImposterState {
  const count: Record<string, number> = Object.create(null); // no prototype, so any player name is a plain key
  for (const t of Object.values(s.votes)) count[t] = (own(count, t) ?? 0) + 1;
  const ranked = Object.entries(count).sort((a, b) => b[1] - a[1]);
  const caught = !!ranked[0] && ranked[0][1] !== ranked[1]?.[1] && ranked[0][0] === s.imposter;
  if (!caught) return finish(s, "imposter", now, { caught: false });
  return s.ending === "guess" ? { ...s, caught: true, phase: "guess", phaseAt: now } : finish(s, "crew", now, { caught: true });
}

/** The topic name a typed guess means: an exact match (ignoring case and punctuation), then the closest spelling. */
export function matchName(s: Pick<ImposterState, "options">, typed: string): string | null {
  const f = foldName(typed);
  if (!f) return null;
  // "Spider-Man" also names "Spider-Man (Peter Parker)": the part before a bracket counts on its own.
  const bare = (o: string) => o.replace(/\s*\(.*\)\s*$/, "");
  const exact = s.options.find((o) => foldName(o) === f) ?? s.options.find((o) => foldName(bare(o)) === f);
  if (exact) return exact;
  const near = closestAnswer(typed, s.options.map(bare));
  return near ? s.options.find((o) => bare(o) === near) ?? null : null;
}

/** Up to `max` topic names for what the imposter has typed so far: names starting with it first, then containing it. */
export function suggest(s: Pick<ImposterState, "options">, typed: string, max = 6): string[] {
  const f = foldName(typed);
  if (!f) return [];
  const starts = s.options.filter((o) => foldName(o).startsWith(f) || foldName(o).split(" ").some((w) => w.startsWith(f)));
  const contains = s.options.filter((o) => !starts.includes(o) && foldName(o).includes(f));
  return [...starts, ...contains].slice(0, max);
}

/**
 * The imposter types the secret: any time during clues (ending "guess", and only when they know they are the
 * imposter, so not with a decoy), or as a last chance once caught. Text that names nobody in the topic is ignored.
 */
export function guess(s: ImposterState, by: string, typed: string, now: number): ImposterState {
  if (by !== s.imposter || s.done) return s;
  if (!(s.phase === "guess" || (s.phase === "clue" && s.ending === "guess" && s.gets !== "decoy"))) return s;
  const name = matchName(s, typed);
  if (!name) return s;
  return finish(s, foldName(name) === foldName(s.secret) ? "imposter" : "crew", now, { guess: name });
}

/**
 * Closes what is waiting on people who left (`gone`): their clues pass at once, the vote counts when everyone here has
 * voted, and a caught imposter who has gone has no last guess to wait for.
 */
export function settle(s: ImposterState, gone: string[], now: number): ImposterState {
  if (s.done || !s.players.some((p) => !gone.includes(p))) return s;
  let x = s;
  const here = (p: string) => !gone.includes(p);
  if (x.phase === "answer" && x.players.filter(here).every((p) => has(x.answers![askRound(x)]!, p))) return readOut(x, now);
  if (x.phase === "talk" && x.players.filter(here).every((p) => x.ready?.includes(p))) return afterTalk(x, now);
  while (x.phase === "clue" && gone.includes(turnPlayer(x)!)) x = clue(x, turnPlayer(x)!, "", now);
  if (x.phase === "vote" && x.players.every((p) => gone.includes(p) || has(x.votes, p))) return tally(x, now);
  if (x.phase === "guess" && gone.includes(x.imposter)) return finish(x, "crew", now, { guess: null });
  return x;
}

/** Clocks: a slow clue passes, a slow vote is counted as it stands, a slow last guess loses. */
export function tick(s: ImposterState, now: number): ImposterState {
  if (s.done) return s;
  if (s.phase === "clue" && now - s.phaseAt > CLUE_MS) return clue(s, turnPlayer(s)!, "", now);
  if (s.phase === "answer" && now - s.phaseAt > ANSWER_MS) return readOut(s, now);
  if (s.phase === "talk" && now - s.phaseAt > talkMs(s)) return afterTalk(s, now);
  if (s.phase === "vote" && now - s.phaseAt > VOTE_MS) return tally(s, now);
  if (s.phase === "guess" && now - s.phaseAt > GUESS_MS) return finish(s, "crew", now, { guess: null });
  return s;
}

/** What one player is allowed to see while the game runs. */
export function redactFor(s: ImposterState, me: string | null): ImposterState {
  if (s.done) return s;
  if (asking(s)) return redactAsk(s, me);
  const votes = s.phase === "vote" ? Object.fromEntries(Object.keys(s.votes).map((k) => [k, k === me ? s.votes[k]! : "?"])) : s.votes;
  // Only a seated crew member may know the secret, and only the imposter's own seat may know the imposter. With a
  // decoy the imposter's seat looks like any crew seat (the decoy as its secret, no imposter) until they are caught.
  const crew = me != null && me !== s.imposter;
  const imp = me != null && me === s.imposter;
  const fooled = imp && s.gets === "decoy" && s.phase !== "guess";
  const secret = crew ? { secret: s.secret, secretId: s.secretId } : fooled ? { secret: s.decoy ?? "", secretId: s.decoyId ?? "" } : { secret: "", secretId: "" };
  return {
    ...s, ...secret, imposter: imp && !fooled ? s.imposter : "", votes, seed: 0,
    hint: imp ? s.hint : undefined, decoy: imp && !fooled ? s.decoy : undefined, decoyId: imp && !fooled ? s.decoyId : undefined,
  };
}

/**
 * Question mode, for one phone. While a round is being answered the crew sees the real question, the imposter sees
 * their own question as if it were everyone's, and a screen with no seat sees neither (the room could read it).
 * Others' answers show as "?". Once a round is read out everyone sees the real question and the answers, and the
 * imposter also learns they had the odd one. The odd question stays hidden from the crew until the end, and later
 * rounds stay hidden from everyone.
 */
function redactAsk(s: ImposterState, me: string | null): ImposterState {
  const r = askRound(s);
  const answering = s.phase === "answer";
  const seated = me != null && s.players.includes(me);
  const imp = seated && me === s.imposter;
  const asks = s.asks!.map((a, i): AskPair => {
    const blank = { id: "", crew: "", odd: "", kind: a.kind };
    if (i > r) return blank;
    const open = i < r || !answering;
    if (imp) return open ? { ...a, id: "" } : { ...blank, crew: a.odd };
    return open || seated ? { ...blank, crew: a.crew } : blank;
  });
  const answers = s.answers!.map((round, i) => (i === r && answering ? Object.fromEntries(Object.entries(round).map(([p, v]) => [p, p === me ? v : "?"])) : round));
  const votes = s.phase === "vote" ? Object.fromEntries(Object.keys(s.votes).map((k) => [k, k === me ? s.votes[k]! : "?"])) : s.votes;
  return { ...s, asks, answers, votes, seed: 0, imposter: imp && (r > 0 || !answering) ? s.imposter : "" };
}
