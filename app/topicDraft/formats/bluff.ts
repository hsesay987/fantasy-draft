// Stat Bluff: a bluffing party game. Each round is a true fact with a blank. Everyone writes a believable lie for it,
// then every lie and the truth are shown shuffled with no names, and everyone picks the one they think is true.
// +2 for finding the truth, +1 to a lie's writer for each player it fooled, and during the reveal everyone can tap the
// funniest lie: +1 to the most tapped. The final round counts double. The host can strike a lie during the pick.
import { shuffle } from "../rng";
import { has, own } from "../party/own";
import type { BluffCard } from "../bluff/types";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const ROUND_CHOICES = [3, 5, 8] as const;
export const DEFAULT_ROUNDS = 5;
export const MAX_LIE = 60;
/** Fewest different lies for a pick: with one, the truth is a coin flip. */
export const MIN_LIES = 2;
/** With sports cards on, every SPORTS_EVERY-th card is one. */
export const SPORTS_EVERY = 2;

export const WRITE_MS = 45_000;
export const PICK_MS = 25_000;
export const REVEAL_MS = 15_000;

export const TRUTH_POINTS = 2;
export const FOOL_POINTS = 1;
export const LAUGH_POINTS = 1;
export const FINAL_TIMES = 2;
/** Number cards: unless the card says otherwise, a lie within this share of the truth is too close. */
export const CLOSE_SHARE = 0.05;

/** Stands for the truth in the shown order. Never a player's name: names can't hold control characters. */
export const TRUTH = "\u0000truth";

export type Phase = "write" | "pick" | "reveal";

export type BluffRound = {
  card: BluffCard;
  /** Writer's name to their lie. */
  lies: Record<string, string>;
  /** Writers (and TRUTH) in the order they were shown. */
  order: string[];
  /** A writer in `order` to the others who wrote the same lie. It shows once, and they all score for it. */
  twins: Record<string, string[]>;
  struck: string[];
  /** Picker to the writer they picked, or TRUTH. */
  picks: Record<string, string>;
  /** Picker to the writer of the lie they laughed at. */
  laughs: Record<string, string>;
  /** The lies with the most laughs. */
  funniest: string[];
  /** 2 on the final round. */
  times: number;
  gained: Record<string, number>;
  /** Fewer than two lies came in, so there was nothing to pick from. */
  calledOff?: true;
};

export type BluffState = {
  players: string[];
  cards: BluffCard[];
  round: number;
  phase: Phase;
  phaseAt: number;
  lies: Record<string, string>;
  order: string[];
  twins: Record<string, string[]>;
  struck: string[];
  /** Picker to an index into `order`. */
  picks: Record<string, number>;
  /** Players who can't change their pick: the host, once they use Strike. */
  fixed: string[];
  /** Reveal: laugher to an index into the last round's `order`. */
  laughs: Record<string, number>;
  points: Record<string, number>;
  history: BluffRound[];
  done: boolean;
  seed: number;
};

/** One answer as every phone sees it during the pick: the words, never who wrote them, and not which is true. */
export type Entry = { text: string; struck: boolean };
export type BluffView = Omit<BluffState, "cards" | "lies" | "order" | "twins" | "picks" | "laughs"> & {
  /** Cards dealt so far. The current one's answer is hidden until its reveal. */
  cards: BluffCard[];
  total: number;
  mine: string | null;
  entries: Entry[];
  mineAt: number | null;
  myPick: number | null;
  myLaugh: number | null;
  /** Who has written, and who has picked: never what. */
  wrote: string[];
  picked: string[];
  /** How many have tapped a laugh this reveal. */
  laughed: number;
  final: boolean;
};

/** `count` cards, new ones first; with sports on, every SPORTS_EVERY-th comes from `sports`. Ones in `avoid` come back only when a bank runs out. */
export function deal(bank: BluffCard[], sports: BluffCard[], count: number, avoid: string[], seed: number): [BluffCard[], number] {
  const seen = new Set(avoid);
  const fresh = (cards: BluffCard[], s: number): [BluffCard[], number] => {
    const [mixed, n] = shuffle(cards, s);
    return [[...mixed.filter((c) => !seen.has(c.id)), ...mixed.filter((c) => seen.has(c.id))], n];
  };
  const [words, s1] = fresh(bank, seed);
  const [games, s2] = fresh(sports, s1);
  const out: BluffCard[] = [];
  for (let i = 0; i < count; i++) {
    const c = sports.length && (i + 1) % SPORTS_EVERY === 0 ? games.shift() ?? words.shift() : words.shift() ?? games.shift();
    if (c) out.push(c);
  }
  return [out, s2];
}

const blank = { lies: {}, order: [], twins: {}, struck: [], picks: {}, fixed: [], laughs: {} };

export function init(o: { players: string[]; bank: BluffCard[]; sports?: BluffCard[]; rounds: number; avoid?: string[]; seed: number; now: number }): BluffState {
  const [cards, seed] = deal(o.bank, o.sports ?? [], o.rounds, o.avoid ?? [], o.seed);
  return {
    players: o.players, cards, round: 0, phase: "write", phaseAt: o.now, ...blank, done: !cards.length,
    points: Object.fromEntries(o.players.map((p) => [p, 0])), history: [], seed,
  };
}

const card = (s: BluffState) => s.cards[s.round]!;
export const isFinal = (s: Pick<BluffState, "round" | "cards">) => s.round === s.cards.length - 1;

/** Spaces squeezed, control characters gone, at most MAX_LIE long. */
export const cleanLie = (t: unknown) => (typeof t === "string" ? t.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_LIE) : "");

/** How words answers are compared: case, accents, punctuation, spaces and a leading "a"/"an"/"the" don't count. */
export const wordKey = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, "").replace(/\s+/g, " ").trim().replace(/^(a|an|the) /, "").replace(/\s/g, "");
/** Same words, give or take a plural "s" or "es". */
export const sameWords = (a: string, b: string) => {
  const x = wordKey(a), y = wordKey(b);
  return !!x && (x === y || x + "s" === y || y + "s" === x || x + "es" === y || y + "es" === x);
};

/** A typed number, or null: "1,665", "3.5" and " 42 " all count. */
export function readNumber(t: string): number | null {
  const s = t.replace(/[,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** How a number shows on the board, the same for lies and the truth so the format gives nothing away. */
export const showNumber = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Why a lie can't be used for this card, or null when it can. Shown on the writer's phone. */
export function refuse(c: BluffCard, text: string): string | null {
  const t = cleanLie(text);
  if (!t) return "Write a lie";
  if (c.num) {
    const n = readNumber(t), truth = Number(c.answer);
    if (n === null) return "This one needs a number";
    if (n === truth) return "That's the truth. Write a lie.";
    const close = c.close ?? Math.abs(truth) * CLOSE_SHARE;
    if (Math.abs(n - truth) <= close) return "Too close to the truth. Try another.";
    return null;
  }
  if (!wordKey(t)) return "Write a lie";
  if ([c.answer, ...(c.alts ?? [])].some((a) => sameWords(a, t))) return "That's the truth. Write a lie.";
  return null;
}

/** How a lie is stored: numbers in the board's format, words as typed. */
const shown = (c: BluffCard, t: string) => (c.num ? showNumber(readNumber(t)!) : t);
export const truthText = (c: BluffCard) => (c.num ? showNumber(Number(c.answer)) : c.answer);

/** A lie, or a changed one, while writing is open. Refused lies (see `refuse`) change nothing. */
export function write(s: BluffState, by: string, text: unknown): BluffState {
  if (s.done || s.phase !== "write" || !s.players.includes(by) || typeof text !== "string" || refuse(card(s), text)) return s;
  const t = shown(card(s), cleanLie(text));
  return own(s.lies, by) === t ? s : { ...s, lies: { ...s.lies, [by]: t } };
}

/** Everyone whose lie an entry is. */
export const writersOf = (r: Pick<BluffRound, "twins">, who: string): string[] => [who, ...(own(r.twins, who) ?? [])];

/** A pick, by place in the list: not your own lie, not a struck one. Changeable until the pick closes. */
export function pick(s: BluffState, by: string, at: unknown): BluffState {
  const who = typeof at === "number" && Number.isInteger(at) ? s.order[at] : undefined;
  if (s.done || s.phase !== "pick" || !s.players.includes(by) || who === undefined || s.fixed.includes(by) || writersOf(s, who).includes(by) || s.struck.includes(who) || own(s.picks, by) === at) return s;
  return { ...s, picks: { ...s.picks, [by]: at as number } };
}

/**
 * The host strikes a lie out: it can't be picked, and picks already on it are dropped. The truth can't be struck, which
 * would tell a host who is playing which one it is, so they pick first and that pick is then final.
 */
export function strike(s: BluffState, by: string, at: unknown): BluffState {
  const who = typeof at === "number" && Number.isInteger(at) ? s.order[at] : undefined;
  if (s.done || s.phase !== "pick" || who === undefined || s.struck.includes(who)) return s;
  const plays = s.players.includes(by);
  if (plays && (!has(s.picks, by) || s.picks[by] === at)) return s;
  const fixed = plays && !s.fixed.includes(by) ? [...s.fixed, by] : s.fixed;
  if (who === TRUTH) return fixed === s.fixed ? s : { ...s, fixed };
  return { ...s, fixed, struck: [...s.struck, who], picks: Object.fromEntries(Object.entries(s.picks).filter(([, i]) => i !== at)) };
}

/** During the reveal: tap the funniest lie, not your own, not a struck one. Changeable until the reveal ends. */
export function laugh(s: BluffState, by: string, at: unknown): BluffState {
  const h = s.history[s.history.length - 1];
  const who = h && typeof at === "number" && Number.isInteger(at) ? h.order[at] : undefined;
  if (s.done || s.phase !== "reveal" || !h || h.calledOff || !s.players.includes(by) || who === undefined || who === TRUTH || writersOf(h, who).includes(by) || h.struck.includes(who) || own(s.laughs, by) === at) return s;
  return { ...s, laughs: { ...s.laughs, [by]: at as number } };
}

/** Writing closes: the lies and the truth are shuffled for the pick, or the round is called off with too few lies. The same lie written twice shows once: a repeat would give away that it isn't the truth. */
function closeWrite(s: BluffState, now: number): BluffState {
  const writers = s.players.filter((p) => has(s.lies, p));
  const first = new Map<string, string>(), twins: Record<string, string[]> = {};
  for (const w of writers) {
    const key = card(s).num ? s.lies[w]! : wordKey(s.lies[w]!), lead = first.get(key);
    if (lead === undefined) first.set(key, w);
    else twins[lead] = [...(own(twins, lead) ?? []), w];
  }
  if (first.size < MIN_LIES) {
    const h: BluffRound = { card: card(s), lies: s.lies, order: writers, twins: {}, struck: [], picks: {}, laughs: {}, funniest: [], times: 1, gained: {}, calledOff: true };
    return { ...s, history: [...s.history, h], phase: "reveal", phaseAt: now };
  }
  const [order, seed] = shuffle([...first.values(), TRUTH], s.seed);
  return { ...s, order, twins, seed, phase: "pick", phaseAt: now };
}

const addPoints = (s: BluffState, gained: Record<string, number>) => Object.fromEntries(s.players.map((p) => [p, (own(s.points, p) ?? 0) + (own(gained, p) ?? 0)]));

function closePick(s: BluffState, now: number): BluffState {
  const times = isFinal(s) ? FINAL_TIMES : 1, gained: Record<string, number> = {};
  const add = (p: string, n: number) => { gained[p] = (gained[p] ?? 0) + n * times; };
  const picks: Record<string, string> = Object.fromEntries(Object.entries(s.picks).map(([v, i]): [string, string] => [v, s.order[i]!]).filter(([, w]) => !s.struck.includes(w)));
  for (const [picker, w] of Object.entries(picks)) {
    if (w === TRUTH) add(picker, TRUTH_POINTS);
    else for (const x of writersOf(s, w)) add(x, FOOL_POINTS);
  }
  const h: BluffRound = { card: card(s), lies: s.lies, order: s.order, twins: s.twins, struck: s.struck, picks, laughs: {}, funniest: [], times, gained };
  return { ...s, points: addPoints(s, gained), history: [...s.history, h], phase: "reveal", phaseAt: now };
}

/** The names with the most votes, if anyone got one. */
function topOf(votes: Record<string, string>): string[] {
  const tally = new Map<string, number>();
  for (const v of Object.values(votes)) tally.set(v, (tally.get(v) ?? 0) + 1);
  const most = Math.max(0, ...tally.values());
  return most ? [...tally].filter(([, n]) => n === most).map(([p]) => p) : [];
}

/** The reveal ends: laughs are counted into the round, then the next card, or the end. */
export function next(s: BluffState, now: number): BluffState {
  if (s.phase !== "reveal" || s.done) return s;
  const h = s.history[s.history.length - 1]!;
  const laughs = Object.fromEntries(Object.entries(s.laughs).map(([v, i]) => [v, h.order[i]!]));
  const funniest = topOf(laughs);
  const bonus = Object.fromEntries(funniest.flatMap((w) => writersOf(h, w)).map((p) => [p, LAUGH_POINTS * h.times]));
  const gained = { ...h.gained };
  for (const [p, n] of Object.entries(bonus)) gained[p] = (gained[p] ?? 0) + n;
  const settled: BluffState = { ...s, points: addPoints(s, bonus), history: [...s.history.slice(0, -1), { ...h, laughs, funniest, gained }] };
  if (s.round + 1 >= s.cards.length) return { ...settled, laughs: {}, done: true };
  return { ...settled, ...blank, round: s.round + 1, phase: "write", phaseAt: now };
}

/** Moves on early once everyone still here has written, or picked. A reveal waits for its clock or the host. */
export function settle(s: BluffState, gone: string[], now: number): BluffState {
  const here = s.players.filter((p) => !gone.includes(p));
  if (!here.length || s.done || s.phase === "reveal") return s;
  if (s.phase === "write") return here.every((p) => has(s.lies, p)) ? closeWrite(s, now) : s;
  return here.every((p) => has(s.picks, p)) ? closePick(s, now) : s;
}

export function tick(s: BluffState, now: number): BluffState {
  if (s.done) return s;
  const late = (ms: number) => now - s.phaseAt >= ms;
  if (s.phase === "write") return late(WRITE_MS) ? closeWrite(s, now) : s;
  if (s.phase === "pick") return late(PICK_MS) ? closePick(s, now) : s;
  return late(REVEAL_MS) ? next(s, now) : s;
}

export const phaseMs = (s: Pick<BluffState, "phase">): number => (s.phase === "write" ? WRITE_MS : s.phase === "pick" ? PICK_MS : REVEAL_MS);

/** Cards played, so a rematch deals new ones. */
export const seenKeys = (s: BluffState) => s.cards.slice(0, s.round + 1).map((c) => c.id);

/** What one phone may know. Who wrote what, which entry is true, and others' picks wait for the reveal. */
export function redactFor(s: BluffState, me: string | null): BluffView {
  const { lies, order, twins, picks, laughs, cards, ...rest } = s;
  const picking = s.phase === "pick";
  const at = me === null ? -1 : order.findIndex((w) => writersOf({ twins }, w).includes(me));
  // The current card's answer, and the page that gives it away, stay on the server until its reveal.
  const dealt = cards.slice(0, s.round + 1).map((c, i) => (i === s.round && s.phase !== "reveal" && !s.done ? { ...c, answer: "", alts: [], src: undefined } : c));
  return {
    ...rest,
    cards: dealt,
    total: cards.length,
    mine: me !== null && has(lies, me) ? lies[me]! : null,
    entries: picking ? order.map((w) => ({ text: w === TRUTH ? truthText(cards[s.round]!) : lies[w]!, struck: s.struck.includes(w) })) : [],
    mineAt: picking && at >= 0 ? at : null,
    myPick: me !== null && has(picks, me) ? picks[me]! : null,
    myLaugh: me !== null && has(laughs, me) ? laughs[me]! : null,
    // Struck writers stay secret too: the list only says which entries are out.
    struck: [],
    wrote: s.players.filter((p) => has(lies, p)),
    picked: s.players.filter((p) => has(picks, p)),
    laughed: Object.keys(laughs).length,
    final: isFinal(s),
    seed: 0,
  };
}
