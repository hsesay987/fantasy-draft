// Mind Link: a few words go up and everyone types one word linking them all. The words people typed become the next
// round's words, so the chain moves on until the room types the same word. One team mode wins together on a full link;
// points mode scores +1 per other player in your group. Close calls wait for a short judge phase fed by the server
// with `judged`, as in Dodge. More groups than the word count go to an anonymous vote before the reveal.
// Pure: the server runs it for rooms. It never imports the word lists: the server loads them (see sayless/source).
import { WRITE_GRACE_MS, matchKey } from "../dodge/rules";
import {
  ANSWER_MAX, ANSWER_MS, JUDGE_MS, MAX_ROUNDS, REVEAL_MS, START_MS, VOTE_MS, WORD_COUNTS,
  groupAnswers, isEcho, judgePairs, linked, mergeGroups, tally, type Group,
} from "../mindlink/rules";
import { has, own } from "../party/own";
import { next as draw, shuffle } from "../rng";
import { wordsOf } from "../sayless/source";

export type MLMode = "team" | "points";

export type MLRound = {
  words: string[];
  /** What each seated player typed, trimmed; "" is a blank. */
  answers: Record<string, string>;
  groups: Group[];
  echo: string[];
  blank: string[];
  /** Players whose group the judge merged into another. */
  judged: string[];
  gained: Record<string, number>;
  linked: boolean;
  /** The next round's words; [] when the game ends with this round. */
  next: string[];
  voted: boolean;
  /** Some close calls were never checked (no judge, a failed call, or the clock), so they counted as different. */
  unchecked?: true;
};

export type MLClosing = { answers: Record<string, string>; groups: Group[]; echo: string[]; blank: string[]; pending: [number, number][]; judged: string[]; unchecked?: true };

export type MLState = {
  players: string[];
  /** Players who left, or quiet seats taken over by a bot (from `settle`): not waited for, not needed for a link. */
  gone: string[];
  mode: MLMode;
  count: number;
  start: "random" | "typed";
  phase: "start" | "answer" | "judge" | "vote" | "reveal";
  phaseAt: number;
  startedAt: number;
  /** 0-based. */
  round: number;
  /** In play this round; [] before the typed start words are picked. */
  words: string[];
  /** Every word the chain has had, start words included. */
  used: string[];
  /** Random words not yet dealt. Hidden. */
  deck: string[];
  typed: Record<string, string>;
  locked: string[];
  /** The round being judged or voted on. Hidden. */
  closing: MLClosing | null;
  candidates: string[];
  votes: Record<string, string[]>;
  points: Record<string, number>;
  history: MLRound[];
  won: boolean;
  done: boolean;
  seed: number;
};

export type MLView = Omit<MLState, "deck" | "seed" | "typed" | "closing" | "votes"> & { mine: string; myVote: string[]; answered: number; voted: number };

const START_DECKS = ["easy", "medium"];

export function init(o: { players: string[]; mode: MLMode; count: number; start: "random" | "typed"; avoid?: string[]; seed: number; now: number }): MLState {
  const count = (WORD_COUNTS as readonly number[]).includes(o.count) ? o.count : 2;
  const mode: MLMode = o.mode === "points" ? "points" : "team";
  const start = o.start === "typed" ? "typed" : "random";
  const avoid = new Set(o.avoid ?? []);
  const keys = new Set<string>();
  const names: string[] = [];
  for (const d of START_DECKS) for (const w of wordsOf(d)) {
    const k = matchKey(w.name);
    if (!k || keys.has(k) || avoid.has(`ml:${k}`)) continue;
    keys.add(k);
    names.push(w.name);
  }
  const [deck, seed] = shuffle(names, o.seed);
  const base: MLState = {
    players: o.players, gone: [], mode, count, start, phase: start === "typed" ? "start" : "answer", phaseAt: o.now, startedAt: o.now,
    round: 0, words: [], used: [], deck, typed: {}, locked: [], closing: null, candidates: [], votes: {},
    points: Object.fromEntries(o.players.map((p) => [p, 0])), history: [], won: false, done: false, seed,
  };
  if (start === "typed") return base;
  const [words, rest] = deal(base, [], count);
  return { ...base, words, used: words, deck: rest, done: words.length < 2 };
}

/** Tops `words` up to `upTo` from the deck, never with a word the chain (or `words`) already has. */
function deal(s: MLState, words: string[], upTo: number): [string[], string[]] {
  const out = [...words];
  const deck = [...s.deck];
  while (out.length < upTo && deck.length) {
    const w = deck.shift()!;
    if (!isEcho(w, [...s.used, ...out])) out.push(w);
  }
  return [out, deck];
}

const here = (s: MLState) => s.players.filter((p) => !s.gone.includes(p));
const writing = (s: MLState, now: number) =>
  !s.done && ((s.phase === "start" && now - s.phaseAt < START_MS + WRITE_GRACE_MS) || (s.phase === "answer" && now - s.phaseAt < ANSWER_MS + WRITE_GRACE_MS));
const allLocked = (s: MLState) => here(s).length > 0 && here(s).every((p) => s.locked.includes(p));
const allVoted = (s: MLState) => here(s).length > 0 && here(s).every((p) => has(s.votes, p));
/** The vote picking typed start words, before round 1 has words. */
const startVote = (s: MLState) => s.phase === "vote" && s.words.length === 0;

/** Saves (or replaces) a start word or an answer. Refused outside those phases, after locking, or if too long or not text. */
export function answer(s: MLState, by: string, text: unknown, now: number): MLState {
  if (!writing(s, now) || !here(s).includes(by) || s.locked.includes(by)) return s;
  if (typeof text !== "string" || text.length > ANSWER_MAX) return s;
  return { ...s, typed: { ...s.typed, [by]: text } };
}

/** A player sends early. The phase closes once everyone still here has. */
export function lock(s: MLState, by: string, now: number): MLState {
  if (!writing(s, now) || !here(s).includes(by) || s.locked.includes(by)) return s;
  const t = { ...s, locked: [...s.locked, by] };
  return allLocked(t) ? closeWriting(t, now) : t;
}

const closeWriting = (s: MLState, now: number) => (s.phase === "start" ? closeStart(s, now) : closeAnswers(s, now));

/** What each seated player typed, trimmed. */
const frozen = (s: MLState) => Object.fromEntries(here(s).map((p) => [p, (own(s.typed, p) ?? "").trim()]));

/**
 * Vote candidates in a seeded random order. Groups come in seat order (start) or size order (rounds), so showing them
 * as they are would tell the room who typed what. The order never changes the result: `tally` breaks ties itself.
 */
function shuffled(groups: Group[], seed: number): [string[], number] {
  return shuffle(groups.map((g) => g.lead), seed);
}

/** Typed start words, one per `matchKey`, blanks dropped. More than count go to a vote; fewer are filled from the deck. */
function closeStart(s: MLState, now: number): MLState {
  const answers = frozen(s);
  const byKey = new Map<string, Group>();
  for (const p of here(s)) {
    const text = answers[p]!;
    const k = matchKey(text);
    if (!k) continue;
    const g = byKey.get(k);
    if (g) { g.members.push(p); if (!g.spellings.includes(text)) g.spellings.push(text); } else byKey.set(k, { lead: text, spellings: [text], members: [p] });
  }
  const groups = [...byKey.values()];
  const t: MLState = { ...s, typed: {}, locked: [], phaseAt: now };
  if (groups.length > s.count) {
    const [candidates, seed] = shuffled(groups, s.seed);
    return { ...t, seed, phase: "vote", candidates, votes: {}, closing: { answers, groups, echo: [], blank: [], pending: [], judged: [] } };
  }
  const [words, deck] = deal(t, groups.map((g) => g.lead), s.count);
  return { ...t, phase: "answer", words, used: words, deck, done: words.length < 2 };
}

/** Answers freeze and group; close calls between group leads go to the judge, else the round scores now. */
function closeAnswers(s: MLState, now: number): MLState {
  const answers = frozen(s);
  const { groups, echo, blank } = groupAnswers(answers, s.players, s.used);
  const pending = judgePairs(groups);
  const t: MLState = { ...s, typed: {}, locked: [], closing: { answers, groups, echo, blank, pending, judged: [] } };
  return pending.length ? { ...t, phase: "judge", phaseAt: now } : score(t, now);
}

const pairKey = ([a, b]: [number, number]) => `${Math.min(a, b)}:${Math.max(a, b)}`;

/** A close call's key: the words in play and both leads, so a verdict can't land on another round or another pair. */
const verdictKey = (s: MLState, c: MLClosing, [a, b]: [number, number]) => `${judgeContext(s)}|${c.groups[a]!.lead}|${c.groups[b]!.lead}`;
const judgeContext = (s: MLState) => `Link for: ${s.words.join(", ")}`;

/** `same: null` is a call nobody checked (no judge, over the cap, a failed call): it counts as different. */
export type MLVerdict = { key: string; same: boolean | null };

/** The close calls still waiting for the judge. `context` (the words in play) is also the judge's cache line. */
export function pendingPairs(s: MLState): { key: string; context: string; a: string; b: string; pair: [number, number] }[] {
  if (s.done || s.phase !== "judge" || !s.closing) return [];
  const c = s.closing;
  const context = judgeContext(s);
  return c.pending.map((pair) => ({ key: verdictKey(s, c, pair), context, a: c.groups[pair[0]]!.lead, b: c.groups[pair[1]]!.lead, pair }));
}

/**
 * Applies the judge's verdicts, matched by `key` from `pendingPairs`; a key not pending now is ignored. "Same" merges
 * the two groups; null (unchecked) keeps them apart and marks the round unchecked. Scores once nothing is pending.
 */
export function judged(s: MLState, verdicts: MLVerdict[], now: number): MLState {
  if (s.done || s.phase !== "judge" || !s.closing || !Array.isArray(verdicts)) return s;
  const c = s.closing;
  const open = new Map(c.pending.map((p) => [verdictKey(s, c, p), p]));
  const same: [number, number][] = [];
  let unchecked = c.unchecked === true;
  for (const v of verdicts) {
    if (!v || typeof v.key !== "string" || (typeof v.same !== "boolean" && v.same !== null)) continue;
    const k = v.key;
    const p = open.get(k);
    if (!p) continue;
    open.delete(k);
    if (v.same === null) unchecked = true;
    else if (v.same) same.push(p);
  }
  if (open.size === c.pending.length) return s;
  const groups = mergeGroups(c.groups, same);
  // Old index -> new index, found through any member. A pair still pending keeps its question only while both of its
  // groups keep their lead: one that joined another group now has a different lead, a call the judge was never asked,
  // so that pair is dropped (counted as different).
  const at = c.groups.map((g) => groups.findIndex((n) => n.members.includes(g.members[0]!)));
  const pending: [number, number][] = [];
  for (const [a, b] of open.values()) {
    const x = at[a]!, y = at[b]!;
    if (x === y || groups[x]!.lead !== c.groups[a]!.lead || groups[y]!.lead !== c.groups[b]!.lead) continue;
    if (!pending.some((p) => pairKey(p) === pairKey([x, y]))) pending.push([x, y]);
  }
  const joined = c.groups.flatMap((g, i) => (groups[at[i]!]!.lead !== g.lead ? g.members : []));
  const t: MLState = { ...s, closing: { ...c, groups, pending, judged: [...c.judged, ...joined], ...(unchecked ? { unchecked: true as const } : {}) } };
  return pending.length ? t : score(t, now);
}

/** True when the round being scored is the last: the team linked, or the round cap is reached. */
const lastRound = (s: MLState, isLinked: boolean) => isLinked || s.round + 1 >= MAX_ROUNDS;

/** Scores the round and checks the link. Then the vote when there are more groups than words, else the reveal. */
function score(s: MLState, now: number): MLState {
  const c = s.closing!;
  const playing = here(s);
  const isLinked = linked(c.groups, c.echo, c.blank, playing);
  const gained: Record<string, number> = Object.fromEntries(s.players.map((p) => [p, 0]));
  if (s.mode === "points") for (const g of c.groups) for (const p of g.members) gained[p] = g.members.length - 1;
  const points = Object.fromEntries(s.players.map((p) => [p, (own(s.points, p) ?? 0) + gained[p]!]));
  const round: MLRound = { words: s.words, answers: c.answers, groups: c.groups, echo: c.echo, blank: c.blank, judged: c.judged, gained, linked: isLinked, next: [], voted: false,
    // A close call left pending here was cut off by the clock: unchecked, like a null verdict.
    ...(c.unchecked || c.pending.length ? { unchecked: true as const } : {}) };
  const t: MLState = { ...s, points, history: [...s.history, round], won: s.won || (s.mode === "team" && isLinked), phaseAt: now };
  if (lastRound(s, isLinked)) return { ...t, phase: "reveal", closing: null };
  if (c.groups.length > s.count) {
    const [candidates, seed] = shuffled(c.groups, s.seed);
    return { ...t, seed, phase: "vote", candidates, votes: {} };
  }
  const [next, deck] = deal(t, c.groups.map((g) => g.lead), 2);
  return reveal(t, next, deck, false, now);
}

function reveal(s: MLState, next: string[], deck: string[], voted: boolean, now: number): MLState {
  const last = s.history[s.history.length - 1]!;
  const history = [...s.history.slice(0, -1), { ...last, next, voted }];
  return { ...s, phase: "reveal", history, deck, closing: null, candidates: [], votes: {}, phaseAt: now };
}

/** A player's picks: up to count distinct candidates, anything else dropped. One vote each; closes once all have voted. */
export function vote(s: MLState, by: string, picks: unknown, now: number): MLState {
  if (s.done || s.phase !== "vote" || !here(s).includes(by) || has(s.votes, by) || !Array.isArray(picks)) return s;
  const valid = [...new Set(picks.filter((p): p is string => typeof p === "string" && s.candidates.includes(p)))].slice(0, s.count);
  const t = { ...s, votes: { ...s.votes, [by]: valid } };
  return allVoted(t) ? closeVote(t, now) : t;
}

function closeVote(s: MLState, now: number): MLState {
  const groups = s.closing?.groups ?? [];
  const typers = Object.fromEntries(groups.map((g) => [g.lead, g.members.length]));
  const picked = tally(s.candidates, s.votes, typers, s.count, s.seed);
  const seed = draw(s.seed)[1];
  // The start vote (typed start words) has no words in play yet: its picks start round 1 instead of a reveal.
  if (startVote(s)) {
    return { ...s, seed, phase: "answer", words: picked, used: picked, closing: null, candidates: [], votes: {}, phaseAt: now };
  }
  const [next, deck] = deal({ ...s, seed }, picked, 2);
  return reveal({ ...s, seed }, next, deck, true, now);
}

/** The next round, or done after a link, the last round, fewer than two players left, or too few words (deck ran out). */
function advance(s: MLState, now: number): MLState {
  const last = s.history[s.history.length - 1];
  if (!last || lastRound(s, last.linked) || here(s).length < 2 || last.next.length < 2) return { ...s, done: true, phaseAt: now };
  return { ...s, round: s.round + 1, phase: "answer", words: last.next, used: [...s.used, ...last.next], typed: {}, locked: [], phaseAt: now };
}

/** Host skip: ends the reveal only. */
export function next(s: MLState, now: number): MLState {
  return s.done || s.phase !== "reveal" ? s : advance(s, now);
}

/** Clocks, one step per call. Deadlines are inclusive. */
export function tick(s: MLState, now: number): MLState {
  if (s.done) return s;
  const t = now - s.phaseAt;
  if (s.phase === "start") return t >= START_MS + WRITE_GRACE_MS ? closeStart(s, now) : s;
  if (s.phase === "answer") return t >= ANSWER_MS + WRITE_GRACE_MS ? closeAnswers(s, now) : s;
  if (s.phase === "judge") return t >= JUDGE_MS ? score(s, now) : s;
  if (s.phase === "vote") return t >= VOTE_MS ? closeVote(s, now) : s;
  return t >= REVEAL_MS ? advance(s, now) : s;
}

/** `gone` is the full list of players who have left (or turned into bots), not just the new ones. Records who has left. Ends the game under two players; closes a phase only waiting on the leavers. */
export function settle(s: MLState, gone: string[], now: number): MLState {
  if (s.done) return s;
  const g = s.players.filter((p) => gone.includes(p));
  const t = g.length === s.gone.length && g.every((p) => s.gone.includes(p)) ? s : { ...s, gone: g };
  if (here(t).length < 2) return { ...t, done: true, phaseAt: now };
  if ((t.phase === "start" || t.phase === "answer") && allLocked(t)) return closeWriting(t, now);
  if (t.phase === "vote" && allVoted(t)) return closeVote(t, now);
  return t;
}

/** Players by points, highest first; ties share a place. */
export function ranked(s: MLState): { name: string; points: number; place: number }[] {
  const rows = s.players.map((name) => ({ name, points: own(s.points, name) ?? 0 })).sort((a, b) => b.points - a.points);
  return rows.map((r) => ({ ...r, place: rows.findIndex((x) => x.points === r.points) + 1 }));
}

/** Every word the chain used, for the room's `seen` list. */
export function seenKeys(s: MLState): string[] {
  return [...new Set(s.used.map((w) => `ml:${matchKey(w)}`))];
}

/**
 * What one seat may see. Never the deck or the seed, nobody else's typing, the closing round or the votes. During a
 * round vote, the round being voted on stays out of `history` and its points out of `points`, so the candidates carry
 * no names and no counts.
 */
export function redactFor(s: MLState, me: string | null): MLView {
  const { typed, votes } = s;
  const writingNow = !s.done && (s.phase === "start" || s.phase === "answer");
  const mine = writingNow && me !== null ? own(typed, me) ?? "" : "";
  const answered = writingNow ? here(s).filter((p) => matchKey(own(typed, p) ?? "")).length : 0;
  const myVote = me !== null ? own(votes, me) ?? [] : [];
  // Seated players only: a leaver's vote still counts in the tally but not on the "X of Y voted" counter.
  const voted = s.phase === "vote" ? here(s).filter((p) => has(votes, p)).length : 0;
  let { history, points } = s;
  if (!s.done && s.phase === "vote" && !startVote(s)) {
    const open = history[history.length - 1]!;
    history = history.slice(0, -1);
    points = Object.fromEntries(Object.entries(points).map(([p, n]) => [p, n - (own(open.gained, p) ?? 0)]));
  }
  return {
    players: s.players, gone: s.gone, mode: s.mode, count: s.count, start: s.start, phase: s.phase, phaseAt: s.phaseAt,
    startedAt: s.startedAt, round: s.round, words: s.words, used: s.used, locked: s.locked, candidates: s.candidates,
    won: s.won, done: s.done, history, points, mine, myVote, answered, voted,
  };
}
