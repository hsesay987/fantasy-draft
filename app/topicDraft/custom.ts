// Custom mode: a player writes their own version of a game, publishes it, and anyone can play it.
// This file is the whole contract: what a custom game holds, what makes it valid, and how it becomes a normal
// GameSetup the existing engines can run. The browser editor and the server both use it, so they cannot disagree.
import type { Item, Scenario } from "./types";
import type { QuizData } from "./trivia/types";
import { DEFAULT_OPTS, type FormatId, type GameSetup } from "../play/types";
import type { VoteCard } from "./party/decks";
import type { Pair } from "./party/insyncDecks";
import type { SayWord } from "./sayless/source";
import { FAMILY_OF, statDefs } from "./stats";

export type CustomKind = "draft" | "summit" | "hotair" | "vote" | "insync" | "sayless" | "dodge" | "npat" | "criteria";

/** A draft pool: things to pick, the stats they are rated on, and the lenses a draft can be judged through. */
export type CustomDraft = {
  /** What the things are called, for headings: "Pizza toppings". */
  noun: string;
  /** Two to six stat names, written by the author: "Crunch". */
  stats: string[];
  items: { name: string; group?: string; values: number[] }[];
  /** How a draft is judged. `weights` lines up with `stats`. At least one. */
  lenses: { title: string; blurb?: string; weights: number[] }[];
};
/** A Summit board: categories of four multiple-choice clues, easiest first. */
export type CustomSummit = { categories: { name: string; clues: { q: string; right: string; wrong: string[] }[] }[] };
/** Hot Air surveys: a question and its answers, most popular first. */
export type CustomHotAir = { surveys: { q: string; answers: string[] }[] };

/** Vote cards: a prompt and its two sides. `ask` is the question every ballot answers. */
export type CustomVote = { ask?: string; cards: { prompt: string; a: string; b: string }[] };
/** In Sync: pairs of opposite ends of a line. */
export type CustomInSync = { pairs: { left: string; right: string }[] };
/** Say Less: secret words, each with its par (clue words a good describer needs). */
export type CustomSayLess = { words: { name: string; par: 2 | 3 | 4 }[] };
/** Dodge: everyday categories with a few obvious answers. */
export type CustomDodge = { categories: string[] };
/** NPAT questions: open prompts ("Something in a junk drawer"), each answered with the round's letter. */
export type CustomNpat = { questions: string[] };
/** Draft missions for a built-in topic: how a draft on it is judged. `weights` lines up with the topic's stats. */
export type CustomCriteria = { topic: string; missions: { title: string; blurb?: string; weights: number[] }[] };

export type CustomContent = CustomDraft | CustomSummit | CustomHotAir | CustomVote | CustomInSync | CustomSayLess | CustomDodge | CustomNpat | CustomCriteria;
/** A published deck as a room's setup carries it: the engines deal from these instead of a built-in deck. */
export type SetupCustom = { slug: string; title: string; /** An 18+ deck: its rooms only list for players with 18+ on. */ mature?: boolean; /** The host's own deck, not published yet: private rooms only. */ unpublished?: true; ask?: string; cards?: VoteCard[]; pairs?: Pair[]; words?: SayWord[]; categories?: string[]; questions?: string[]; /** A draft pool in a room: set only by the server's loader, never sent by a client. */ draft?: { items: Item[]; missions: Scenario[] } };
export type CustomGameData = { kind: CustomKind; title: string; description: string; content: CustomContent };

/** `room`: the game only runs in online rooms, so its deck is played from a room. */
/**
 * `formats` are what the game plays as; `room` means it is only played in a room. `rooms` are room games a solo kind
 * can also be played in: a Summit board's categories are four clues easy to hard, which is what Party Trivia and Top
 * Rung deal from.
 */
export const CUSTOM_KINDS: { kind: CustomKind; title: string; blurb: string; formats: FormatId[]; room?: boolean; rooms?: FormatId[] }[] = [
  { kind: "draft", title: "Draft pool", blurb: "Your own things to draft, rated on stats you choose, judged through lenses you write.", formats: ["spin", "snake", "auction", "blind", "keep"] },
  { kind: "summit", title: "Summit board", blurb: "Your own trivia categories, four clues each, easy to hard. Also plays in Party Trivia and Top Rung rooms.", formats: ["jeopardy"], rooms: ["partytrivia", "toprung"] },
  { kind: "hotair", title: "Hot Air surveys", blurb: "Your own “name something…” questions with ranked answers.", formats: ["feud"] },
  { kind: "vote", title: "Vote deck", blurb: "Your own two-sided questions. The room votes and guesses the majority.", formats: ["vote"], room: true },
  { kind: "insync", title: "In Sync deck", blurb: "Your own pairs of opposites for the room to tune into.", formats: ["insync"], room: true },
  { kind: "sayless", title: "Say Less deck", blurb: "Your own secret words to describe in as few clues as possible.", formats: ["sayless"], room: true },
  { kind: "dodge", title: "Dodge deck", blurb: "Your own categories. Guess the obvious answer, then dodge it.", formats: ["dodge"], room: true },
  { kind: "npat", title: "NPAT questions", blurb: "Your own open questions. Each round draws a letter and everyone answers with it.", formats: ["npat"], room: true },
  { kind: "criteria", title: "Draft missions", blurb: "Your own missions for a TopPic topic: say how much each stat counts, then draft against them.", formats: ["snake", "spin", "auction", "keep"] },
];
export const customKind = (kind: string) => CUSTOM_KINDS.find((k) => k.kind === kind);
/**
 * Kinds an admin can add to the game itself, as a "Community pick": party decks join a room game's deck list, a Summit
 * board joins Party Trivia's and Top Rung's topics, draft missions join their topic's missions. Draft pools and Hot Air
 * surveys have no list in the game to join.
 */
export const IN_GAME_KINDS: CustomKind[] = ["vote", "insync", "sayless", "dodge", "summit", "criteria"];
/** Kinds a party room plays as its deck, so an admin can pre-approve them for tournament lineups. */
export const ROOM_DECK_KINDS: CustomKind[] = ["vote", "insync", "sayless", "dodge", "summit", "npat"];

export const LIMITS = {
  title: 60, description: 240, noun: 30, stat: 20, name: 50, group: 30, lensTitle: 50, lensBlurb: 120, question: 160, answer: 50, category: 40,
  stats: [2, 6], items: [8, 120], lenses: [1, 6], categories: [4, 8], clues: 4, wrong: 3, surveys: [5, 20], answers: [3, 5],
  prompt: 160, side: 40, end: 40, word: 40, dodgeCategory: 50, cards: [8, 60], pairs: [8, 60], words: [20, 200], dodgeCategories: [12, 80],
  npatQuestion: 60, npatQuestions: [8, 80], missions: [1, 8],
} as const;

const text = (v: unknown, max: number): string => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const dupes = (xs: string[]) => { const seen = new Set<string>(); return xs.filter((x) => { const k = fold(x); if (seen.has(k)) return true; seen.add(k); return false; }); };
const between = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export type Checked = { ok: true; data: CustomGameData } | { ok: false; errors: string[] };

/**
 * Clean a custom game and say everything that is wrong with it, in words an author can act on.
 * Nothing here trusts its input: the server runs it on whatever a client sends.
 */
export function checkCustom(input: unknown): Checked {
  const raw = (input ?? {}) as Record<string, unknown>;
  const errors: string[] = [];
  const kind = String(raw.kind) as CustomKind;
  if (!customKind(kind)) return { ok: false, errors: ["Choose what kind of game this is."] };
  const title = text(raw.title, LIMITS.title), description = text(raw.description, LIMITS.description);
  if (title.length < 3) errors.push("Give your game a title of at least 3 letters.");
  const c = (raw.content ?? {}) as Record<string, unknown>;
  let content: CustomContent;

  if (kind === "draft") {
    const stats = list(c.stats).map((s) => text(s, LIMITS.stat)).filter(Boolean);
    if (!between(stats.length, LIMITS.stats)) errors.push(`Add between ${LIMITS.stats[0]} and ${LIMITS.stats[1]} stats.`);
    if (dupes(stats).length) errors.push(`Two stats share a name: ${dupes(stats)[0]}.`);
    const items = list(c.items).map((i) => {
      const o = (i ?? {}) as Record<string, unknown>;
      return { name: text(o.name, LIMITS.name), group: text(o.group, LIMITS.group) || undefined, values: stats.map((_, k) => Math.round(Math.min(100, Math.max(0, Number(list(o.values)[k]) || 0)))) };
    }).filter((i) => i.name);
    if (!between(items.length, LIMITS.items)) errors.push(`Add between ${LIMITS.items[0]} and ${LIMITS.items[1]} things to draft (you have ${items.length}).`);
    const twice = dupes(items.map((i) => i.name));
    if (twice.length) errors.push(`"${twice[0]}" is listed twice.`);
    const flat = stats.findIndex((_, k) => items.length > 1 && items.every((i) => i.values[k] === items[0]!.values[k]));
    if (flat >= 0) errors.push(`Everything has the same ${stats[flat]}. Vary it, or remove that stat.`);
    const lenses = list(c.lenses).map((l) => {
      const o = (l ?? {}) as Record<string, unknown>;
      return { title: text(o.title, LIMITS.lensTitle), blurb: text(o.blurb, LIMITS.lensBlurb) || undefined, weights: stats.map((_, k) => Math.min(3, Math.max(0, Number(list(o.weights)[k]) || 0))) };
    }).filter((l) => l.title);
    if (!between(lenses.length, LIMITS.lenses)) errors.push(`Add between ${LIMITS.lenses[0]} and ${LIMITS.lenses[1]} ways to judge a draft.`);
    const dead = lenses.find((l) => l.weights.every((w) => w === 0));
    if (dead) errors.push(`"${dead.title}" does not weigh any stat.`);
    content = { noun: text(c.noun, LIMITS.noun) || "Picks", stats, items, lenses };
  } else if (kind === "summit") {
    const categories = list(c.categories).map((cat) => {
      const o = (cat ?? {}) as Record<string, unknown>;
      return {
        name: text(o.name, LIMITS.category),
        clues: list(o.clues).slice(0, LIMITS.clues).map((cl) => {
          const q = (cl ?? {}) as Record<string, unknown>;
          return { q: text(q.q, LIMITS.question), right: text(q.right, LIMITS.answer), wrong: list(q.wrong).map((w) => text(w, LIMITS.answer)).filter(Boolean).slice(0, LIMITS.wrong) };
        }),
      };
    }).filter((cat) => cat.name);
    if (!between(categories.length, LIMITS.categories)) errors.push(`Add between ${LIMITS.categories[0]} and ${LIMITS.categories[1]} categories.`);
    if (dupes(categories.map((x) => x.name)).length) errors.push(`Two categories share a name: ${dupes(categories.map((x) => x.name))[0]}.`);
    for (const cat of categories) {
      if (cat.clues.length !== LIMITS.clues || cat.clues.some((cl) => !cl.q || !cl.right)) { errors.push(`"${cat.name}" needs ${LIMITS.clues} clues, each with a question and a right answer.`); continue; }
      const bad = cat.clues.find((cl) => cl.wrong.length !== LIMITS.wrong || dupes([cl.right, ...cl.wrong]).length);
      if (bad) errors.push(`In "${cat.name}", "${bad.q}" needs ${LIMITS.wrong} wrong answers that all differ from the right one.`);
    }
    content = { categories };
  } else if (kind === "vote") {
    const cards = list(c.cards).map((x) => { const o = (x ?? {}) as Record<string, unknown>; return { prompt: text(o.prompt, LIMITS.prompt), a: text(o.a, LIMITS.side), b: text(o.b, LIMITS.side) }; })
      .filter((x) => x.prompt || x.a || x.b);
    if (!between(cards.length, LIMITS.cards)) errors.push(`Add between ${LIMITS.cards[0]} and ${LIMITS.cards[1]} cards (you have ${cards.length}).`);
    const half = cards.find((x) => !x.prompt || !x.a || !x.b);
    if (half) errors.push(`"${half.prompt || half.a || half.b}" needs a prompt and two sides.`);
    const same = cards.find((x) => x.a && fold(x.a) === fold(x.b));
    if (same) errors.push(`"${same.prompt}" has the same answer on both sides.`);
    if (dupes(cards.map((x) => x.prompt)).length) errors.push(`"${dupes(cards.map((x) => x.prompt))[0]}" is listed twice.`);
    const ask = text(c.ask, LIMITS.prompt);
    content = { ...(ask ? { ask } : {}), cards };
  } else if (kind === "insync") {
    const pairs = list(c.pairs).map((x) => { const o = (x ?? {}) as Record<string, unknown>; return { left: text(o.left, LIMITS.end), right: text(o.right, LIMITS.end) }; }).filter((x) => x.left || x.right);
    if (!between(pairs.length, LIMITS.pairs)) errors.push(`Add between ${LIMITS.pairs[0]} and ${LIMITS.pairs[1]} pairs (you have ${pairs.length}).`);
    const half = pairs.find((x) => !x.left || !x.right);
    if (half) errors.push(`"${half.left || half.right}" needs an opposite end.`);
    const same = pairs.find((x) => x.left && fold(x.left) === fold(x.right));
    if (same) errors.push(`"${same.left}" is the same at both ends.`);
    const keys = pairs.map((x) => `${x.left} / ${x.right}`);
    if (dupes(keys).length) errors.push(`"${dupes(keys)[0]}" is listed twice.`);
    content = { pairs };
  } else if (kind === "sayless") {
    const words = list(c.words).map((x) => { const o = (x ?? {}) as Record<string, unknown>; const p = Number(o.par); return { name: text(o.name, LIMITS.word), par: (p === 2 || p === 4 ? p : 3) as 2 | 3 | 4 }; }).filter((x) => x.name);
    if (!between(words.length, LIMITS.words)) errors.push(`Add between ${LIMITS.words[0]} and ${LIMITS.words[1]} words (you have ${words.length}).`);
    if (dupes(words.map((x) => x.name)).length) errors.push(`"${dupes(words.map((x) => x.name))[0]}" is listed twice.`);
    content = { words };
  } else if (kind === "dodge") {
    const categories = list(c.categories).map((x) => text(x, LIMITS.dodgeCategory)).filter(Boolean);
    if (!between(categories.length, LIMITS.dodgeCategories)) errors.push(`Add between ${LIMITS.dodgeCategories[0]} and ${LIMITS.dodgeCategories[1]} categories (you have ${categories.length}).`);
    if (dupes(categories).length) errors.push(`"${dupes(categories)[0]}" is listed twice.`);
    content = { categories };
  } else if (kind === "criteria") {
    const topic = String(c.topic ?? "");
    const stats = draftStats(topic);
    if (!stats.length) errors.push("Pick a topic to write missions for.");
    const missions = list(c.missions).map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      const w = list(o.weights);
      return { title: text(o.title, LIMITS.lensTitle), blurb: text(o.blurb, LIMITS.lensBlurb) || undefined, weights: stats.map((_, k) => Math.min(3, Math.max(0, Math.round((Number(w[k]) || 0) * 2) / 2))) };
    }).filter((m) => m.title);
    if (!between(missions.length, LIMITS.missions)) errors.push(`Add between ${LIMITS.missions[0]} and ${LIMITS.missions[1]} missions.`);
    if (dupes(missions.map((m) => m.title)).length) errors.push(`"${dupes(missions.map((m) => m.title))[0]}" is listed twice.`);
    const dead = stats.length ? missions.find((m) => m.weights.every((x) => x === 0)) : undefined;
    if (dead) errors.push(`"${dead.title}" does not weigh any stat.`);
    content = { topic, missions };
  } else if (kind === "npat") {
    const questions = list(c.questions).map((x) => text(x, LIMITS.npatQuestion)).filter(Boolean);
    if (!between(questions.length, LIMITS.npatQuestions)) errors.push(`Add between ${LIMITS.npatQuestions[0]} and ${LIMITS.npatQuestions[1]} questions (you have ${questions.length}).`);
    if (dupes(questions).length) errors.push(`"${dupes(questions)[0]}" is listed twice.`);
    content = { questions };
  } else {
    const surveys = list(c.surveys).map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return { q: text(o.q, LIMITS.question), answers: list(o.answers).map((a) => text(a, LIMITS.answer)).filter(Boolean).slice(0, LIMITS.answers[1]) };
    }).filter((s) => s.q);
    if (!between(surveys.length, LIMITS.surveys)) errors.push(`Add between ${LIMITS.surveys[0]} and ${LIMITS.surveys[1]} questions.`);
    for (const s of surveys) {
      if (s.answers.length < LIMITS.answers[0]) errors.push(`"${s.q}" needs at least ${LIMITS.answers[0]} answers, most popular first.`);
      else if (dupes(s.answers).length) errors.push(`"${s.q}" lists "${dupes(s.answers)[0]}" twice.`);
    }
    content = { surveys };
  }
  return errors.length ? { ok: false, errors: [...new Set(errors)].slice(0, 8) } : { ok: true, data: { kind, title, description, content } };
}

/** Every piece of text a player wrote, for the moderation check before publishing. */
export function customText(g: CustomGameData): string[] {
  const c = g.content as Partial<CustomDraft & CustomSummit & CustomHotAir & CustomVote & CustomInSync & CustomSayLess & CustomDodge>;
  const deck = g.kind === "summit" ? [] : [
    c.ask ?? "", ...(c.cards ?? []).flatMap((x) => [x.prompt, x.a, x.b]), ...(c.pairs ?? []).flatMap((x) => [x.left, x.right]),
    ...(c.words ?? []).map((x) => x.name), ...(g.kind === "dodge" ? (c.categories as unknown as string[]) ?? [] : []),
    ...(g.kind === "npat" ? (g.content as CustomNpat).questions ?? [] : []),
    ...(g.kind === "criteria" ? (g.content as CustomCriteria).missions ?? [] : []).flatMap((m) => [m.title, m.blurb ?? ""]),
  ];
  return [...deck,
    g.title, g.description, c.noun ?? "", ...(c.stats ?? []),
    ...(c.items ?? []).flatMap((i) => [i.name, i.group ?? ""]),
    ...(c.lenses ?? []).flatMap((l) => [l.title, l.blurb ?? ""]),
    ...(g.kind === "summit" ? c.categories ?? [] : []).flatMap((cat) => [cat.name, ...cat.clues.flatMap((cl) => [cl.q, cl.right, ...cl.wrong])]),
    ...(c.surveys ?? []).flatMap((s) => [s.q, ...s.answers]),
  ].filter(Boolean);
}

/** How much is in it, for a card: "24 picks · 3 lenses". */
export function customSummary(g: Pick<CustomGameData, "kind" | "content">): string {
  const c = g.content as Partial<CustomDraft & CustomSummit & CustomHotAir>;
  const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
  if (g.kind === "draft") return `${n(c.items?.length ?? 0, "pick")} · ${n(c.stats?.length ?? 0, "stat")} · ${n(c.lenses?.length ?? 0, "lens", "lenses")}`;
  if (g.kind === "summit") return `${n(c.categories?.length ?? 0, "category", "categories")} · ${(c.categories?.length ?? 0) * LIMITS.clues} clues`;
  const d = g.content as Partial<CustomVote & CustomInSync & CustomSayLess>;
  if (g.kind === "vote") return n(d.cards?.length ?? 0, "card");
  if (g.kind === "insync") return n(d.pairs?.length ?? 0, "pair");
  if (g.kind === "sayless") return n(d.words?.length ?? 0, "word");
  if (g.kind === "dodge") return n((g.content as CustomDodge).categories?.length ?? 0, "category", "categories");
  if (g.kind === "npat") return n((g.content as CustomNpat).questions?.length ?? 0, "question");
  if (g.kind === "criteria") return n((g.content as CustomCriteria).missions?.length ?? 0, "mission");
  return n(c.surveys?.length ?? 0, "question");
}

const slugOf = (s: string) => fold(s).replace(/ /g, "-") || "x";
/** Stat keys are made from the author's names, so two games never collide with each other or the built-in stats. */
const statKey = (name: string, i: number) => `c${i}-${slugOf(name)}`;

export const POOL_PREFIX = "custom:";
export const isCustomPool = (pool: string) => pool.startsWith(POOL_PREFIX);

/** The stats a built-in topic's drafts are judged on, in order; empty when the topic can't be drafted (gear pools feed Loadout only). */
export function draftStats(topic: string): string[] {
  const family = FAMILY_OF[topic];
  return family && family !== "gear" ? statDefs(topic).map((d) => d.key) : [];
}
/** Draft missions as the engine's scenarios. Ids are `cm-<n>`, so they never collide with built-in missions. */
export function criteriaMissions(c: CustomCriteria): Scenario[] {
  const stats = draftStats(c.topic);
  return c.missions.map((m, n) => ({ id: `cm-${n}`, title: m.title, blurb: m.blurb ?? "", weights: Object.fromEntries(stats.map((k, i) => [k, m.weights[i] ?? 0]).filter(([, w]) => (w as number) > 0)) }));
}

/** The draft pool as engine items. Stat keys carry their position so the judge can show the author's own names. */
export function customItems(d: CustomDraft): Item[] {
  return d.items.map((i, n) => ({
    id: `cu-${n}-${slugOf(i.name)}`, name: i.name, universe: i.group ?? d.noun, archetype: d.noun,
    stats: Object.fromEntries(d.stats.map((s, k) => [statKey(s, k), i.values[k] ?? 0])), tags: [], custom: true,
  }));
}
export function customMissions(d: CustomDraft): Scenario[] {
  return d.lenses.map((l, n) => ({ id: `lens-${n}`, title: l.title, blurb: l.blurb ?? "", weights: Object.fromEntries(d.stats.map((s, k) => [statKey(s, k), l.weights[k] ?? 0]).filter(([, w]) => (w as number) > 0)) }));
}
/** The author's name for a custom stat key ("c0-crunch" reads "Crunch"). */
export const customStatName = (d: CustomDraft, key: string) => d.stats[Number(/^c(\d+)-/.exec(key)?.[1] ?? -1)] ?? key;

export function customQuiz(g: CustomGameData): QuizData | undefined {
  if (g.kind === "summit") return { categories: (g.content as CustomSummit).categories.map((c) => ({ name: c.name, clues: c.clues })) };
  if (g.kind === "hotair") return { surveys: (g.content as CustomHotAir).surveys.map((s) => ({ q: s.q, answers: s.answers, decoys: [] })) };
  return undefined;
}

export type CustomPlay = { format: FormatId; players: string[]; aiPlayers: string[]; lens?: number; seed: number; id: string };

/** Turn a published custom game into a setup the normal engines run. `slug` only labels the pool. */
export function customSetup(g: CustomGameData, slug: string, play: CustomPlay): GameSetup {
  const meta = customKind(g.kind)!;
  const format = meta.formats.includes(play.format) ? play.format : meta.formats[0]!;
  const base = { id: play.id, format, pool: `${POOL_PREFIX}${slug}`, players: play.players, aiPlayers: play.aiPlayers, mystery: false, loadout: null, roles: [], seed: play.seed };
  if (g.kind !== "draft") {
    const quiz = customQuiz(g)!;
    const rounds = g.kind === "summit" ? quiz.categories!.length : Math.min(8, quiz.surveys!.length);
    return { ...base, mission: { id: "quiz", title: g.title, blurb: g.description, weights: {} }, opts: { ...DEFAULT_OPTS, teamSize: rounds, timerSeconds: null }, quiz };
  }
  const d = g.content as CustomDraft;
  const items = customItems(d), missions = customMissions(d);
  const perPlayer = Math.floor(items.length / Math.max(play.players.length, 1));
  const teamSize = Math.max(2, Math.min(5, perPlayer));
  return {
    ...base,
    mission: missions[Math.min(play.lens ?? 0, missions.length - 1)]!,
    opts: { ...DEFAULT_OPTS, customItems: items, teamSize, rankSize: Math.max(3, Math.min(8, items.length)), budget: teamSize * 5, timerSeconds: null },
  };
}

/** A published draft pool as a room plays it: every thing and every way to judge, loaded by the server. */
export function customDraftDeck(g: CustomGameData, slug: string): SetupCustom {
  const d = g.content as CustomDraft;
  return { slug, title: g.title, draft: { items: customItems(d), missions: customMissions(d) } };
}

/** Team size for a draft pool in a room, the rule solo uses: each player gets 2 to 5 picks. */
export function draftRoomSize(items: number, players: number): { teamSize: number; rankSize: number; budget: number } | { error: string } {
  const perPlayer = Math.floor(items / Math.max(players, 1));
  if (perPlayer < 2) return { error: `This pool has ${items} things: up to ${Math.floor(items / 2)} players` };
  const teamSize = Math.min(5, perPlayer);
  return { teamSize, rankSize: Math.max(3, Math.min(8, items)), budget: teamSize * 5 };
}

/** A published party deck as the engines deal from it. Ids carry `cu-` so they never collide with built-in cards. */
export function customDeck(g: CustomGameData, slug: string): SetupCustom {
  const base = { slug, title: g.title };
  if (g.kind === "draft") return customDraftDeck(g, slug);
  if (g.kind === "vote") return { ...base, ...((g.content as CustomVote).ask ? { ask: (g.content as CustomVote).ask } : {}), cards: (g.content as CustomVote).cards.map((x, i) => ({ id: `cu-${i + 1}`, prompt: x.prompt, a: x.a, b: x.b })) };
  if (g.kind === "insync") return { ...base, pairs: (g.content as CustomInSync).pairs.map((x, i) => ({ id: `cu-${i + 1}`, left: x.left, right: x.right })) };
  if (g.kind === "sayless") return { ...base, words: (g.content as CustomSayLess).words.map((x) => ({ name: x.name, par: x.par })) };
  if (g.kind === "dodge") return { ...base, categories: [...(g.content as CustomDodge).categories] };
  if (g.kind === "npat") return { ...base, questions: [...(g.content as CustomNpat).questions] };
  return base;
}
