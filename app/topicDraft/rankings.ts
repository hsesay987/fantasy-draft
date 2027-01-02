// Community rankings: lists of entries that signed-in players thumb up or down.
// This file is the shared contract: the score, what a player's list may hold, and the built-in lists TopPic keeps.
// The list builder in the browser and the server both use it, so they cannot disagree.
import { CATEGORIES, TOPICS } from "../play/categories";
import type { FormatId } from "../play/types";
import { getCatalog } from "./catalogs";
import { statDefs } from "./stats";

/** `stat`: one topic's things ranked on one stat ("Strongest: Superheroes"), so stats can be tuned against what players think. */
export type RankKind = "games" | "topics" | "category" | "stat" | "player";

/** One entry as it is stored. `key` is unique in its list; `imageQuery` finds its picture ("herowiki:Superman"). */
export type RankEntrySpec = { key: string; name: string; topicId?: string; entitySlug?: string; imageQuery?: string };
export type BuiltInList = { slug: string; kind: Exclude<RankKind, "player">; topicId?: string; title: string; description: string; entries: RankEntrySpec[] };

/**
 * Wilson score lower bound at 95% confidence: how good an entry surely is, given its votes.
 * Three early thumbs up can't outrank three hundred later ones, and no votes scores 0.
 */
export function wilson(ups: number, downs: number): number {
  const n = ups + downs;
  if (n <= 0) return 0;
  const z = 1.96, p = ups / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n);
}

/** The names players see for each game, in the order the games page shows them. A web test keeps it in step with FORMATS. */
export const GAME_TITLES: Record<FormatId, string> = {
  snake: "Classic Draft", auction: "Auction", loadout: "Loadout", position: "Positions", blind: "Blind Rank", spin: "Spin Draft",
  keep: "Keep or Delete", feud: "Hot Air", jeopardy: "Summit", imposter: "Imposter", vote: "Vote Games", insync: "In-Sync",
  partytrivia: "Party Trivia", mafia: "Mafia", vowelparty: "Vowel Party", pecking: "Pecking Order", sayless: "Say Less",
  npat: "Name Place Animal Thing", dodge: "Miss Me With That…", toprung: "Top Rung", mindlink: "Mind Link", degrees: "Six Degrees of…", turncoat: "Turncoat", punchline: "Punch Line", tallorder: "Tall Order", bluff: "Stat Bluff", vowelplay: "Vowel Play",
};

/** Topics made of other topics: they have no things of their own to rank. */
const MIXED = new Set(["fictional", "heroes-villains"]);

/** Every list TopPic keeps itself: the games, the topics, and the things inside each topic. */
export function builtInLists(): BuiltInList[] {
  const games: BuiltInList = {
    slug: "games", kind: "games", title: "Best TopPic games", description: "Every game on TopPic. Thumbs up the ones you love.",
    entries: (Object.keys(GAME_TITLES) as FormatId[]).map((id) => ({ key: id, name: GAME_TITLES[id] })),
  };
  const topics: BuiltInList = {
    slug: "topics", kind: "topics", title: "Best topics", description: "Which topics make the best games?",
    entries: TOPICS.map((t) => ({ key: t.id, name: t.title, topicId: t.id })),
  };
  const inside = CATEGORIES.filter((c) => !c.hidden && !MIXED.has(c.id) && getCatalog(c.id).length > 0).map((c): BuiltInList => ({
    slug: `topic-${c.id}`, kind: "category", topicId: c.id, title: `Best of ${c.title}`, description: `Everything in ${c.title}, ranked by players.`,
    entries: getCatalog(c.id).map((i) => ({ key: i.id, name: i.name, topicId: c.id, entitySlug: i.id, ...(i.q ? { imageQuery: i.q } : {}) })),
  }));
  return [games, topics, ...inside, ...inside.flatMap(statLists)];
}

/**
 * A topic's things ranked on each stat people rate by opinion. Measured stats come from a cited source (NBA scoring,
 * box office), so they get no list. Only stats nearly every thing in the topic has.
 */
function statLists(topic: BuiltInList): BuiltInList[] {
  const id = topic.topicId!, items = getCatalog(id), title = topic.title.replace(/^Best of /, "");
  return statDefs(id)
    .filter((d) => d.method === "editorial" && items.filter((i) => typeof i.stats[d.key] === "number").length >= items.length * 0.8)
    .map((d) => ({
      slug: `stat-${id}-${d.key}`, kind: "stat", topicId: id, title: `${d.best}: ${title}`,
      description: `${d.basis} Thumb up the ones you think rate highest for ${d.label}.`,
      entries: topic.entries,
    }));
}

/** The stat a stat list ranks ("power" for stat-superheroes-power), or null for any other list. */
export function statOfList(l: { slug: string; topicId?: string | null }): string | null {
  const head = `stat-${l.topicId ?? ""}-`;
  return l.topicId && l.slug.startsWith(head) ? l.slug.slice(head.length) || null : null;
}

export const LIST_LIMITS = { title: [3, 60], description: 240, entries: [5, 50], name: 50, perAuthor: 40, hideAtReports: 5 } as const;

const text = (v: unknown, max: number): string => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type PlayerList = { title: string; description: string; entries: RankEntrySpec[] };
export type CheckedList = { ok: true; data: PlayerList } | { ok: false; errors: string[] };

/**
 * Clean a player's list and say what is wrong with it. An entry from a topic must exist in that topic and takes its
 * name and picture from it; a typed entry keeps its text. Nothing here trusts its input.
 */
export function checkRankList(input: unknown): CheckedList {
  const raw = (input ?? {}) as Record<string, unknown>;
  const title = text(raw.title, LIST_LIMITS.title[1]), description = text(raw.description, LIST_LIMITS.description);
  const { entries, errors } = cleanEntries(raw.entries);
  if (title.length < LIST_LIMITS.title[0]) errors.unshift(`Give your list a title of at least ${LIST_LIMITS.title[0]} letters.`);
  const [lo, hi] = LIST_LIMITS.entries;
  if (entries.length < lo || entries.length > hi) errors.push(`Add between ${lo} and ${hi} entries (you have ${entries.length}).`);
  return errors.length ? { ok: false, errors: [...new Set(errors)].slice(0, 8) } : { ok: true, data: { title, description, entries } };
}

/** The entries that are fine on their own (at most 50), and what was wrong with the rest. A save keeps the good ones. */
export function cleanEntries(input: unknown): { entries: RankEntrySpec[]; errors: string[] } {
  const entries: RankEntrySpec[] = [];
  const errors: string[] = [];
  for (const e of Array.isArray(input) ? input.slice(0, 200) : []) {
    const o = (e ?? {}) as Record<string, unknown>;
    const topicId = text(o.topicId, 30), slug = text(o.entitySlug, 80);
    let spec: RankEntrySpec;
    if (topicId || slug) {
      const item = getCatalog(topicId).find((i) => i.id === slug);
      if (!item) { errors.push(`"${text(o.name, LIST_LIMITS.name) || slug}" isn't in that topic any more. Remove it or type it in.`); continue; }
      spec = { key: `${topicId}:${item.id}`, name: item.name, topicId, entitySlug: item.id, ...(item.q ? { imageQuery: item.q } : {}) };
    } else {
      const name = text(o.name, LIST_LIMITS.name);
      if (!name) continue;
      spec = { key: `t:${fold(name) || "x"}`, name };
    }
    if (entries.some((x) => x.key === spec.key || fold(x.name) === fold(spec.name))) { errors.push(`"${spec.name}" is on the list twice.`); continue; }
    entries.push(spec);
  }
  return { entries: entries.slice(0, LIST_LIMITS.entries[1] + 1), errors };
}

/** The words a player wrote, for the moderation check before publishing. Topic entries are TopPic's own names. */
export const listText = (l: PlayerList): string[] => [l.title, l.description, ...l.entries.filter((e) => !e.topicId).map((e) => e.name)].filter(Boolean);
