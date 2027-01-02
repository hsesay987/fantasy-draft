// The topics (or decks) each game can play from, as the setup screens list them, and which ones a setup starts with.
// One source for PartySetup, SetupScreen's default and the tournament lineup, so the lists never drift apart.
import { CATALOG_META, getCatalog } from "../topicDraft/catalogs";
import { OPTION_COUNT } from "../topicDraft/formats/imposter";
import { DECKS } from "../topicDraft/party/decks";
import { INSYNC_DECKS } from "../topicDraft/party/insyncDecks";
import { SAY_DECKS } from "../topicDraft/sayless/decks";
import { NPAT_SETS, categoryOf } from "../topicDraft/npat/categories";
import { QUESTIONS_POOL } from "../topicDraft/npat/questions";
import { PECKING_META } from "../topicDraft/pecking/meta";
import { CHAIN_TOPICS } from "../topicDraft/chain/topics";
import { DODGE_DECKS } from "../topicDraft/dodge/decks";
import { mixTitle } from "../topicDraft/party/mixTitle";
import { deckKindFor, isPick } from "./communityPicks";
import { TURNCOAT_POOL } from "../topicDraft/turncoat/questions";
import { PUNCH_POOL } from "../topicDraft/punchline/cards";
import { TALL_POOL } from "../topicDraft/formats/tallorder";
import { BLUFF_POOL } from "../topicDraft/bluff/types";
import { MINDLINK_POOL, poolTitleFor } from "../topicDraft/party/pools";
import { VOWEL_TOPICS } from "../topicDraft/party/vowelTopics";
import { hasTrivia } from "../topicDraft/trivia/pools";
import { CATEGORIES, category, formatsFor } from "./categories";
import { PARTY_FORMATS, type FormatId } from "./types";

export type TopicOption = { id: string; title: string; blurb?: string };

/** Topics Imposter can use: any character pool big enough for a secret plus look-alikes to guess from. */
export const IMPOSTER_TOPICS = CATALOG_META.filter((m) => m.kind === "character" && getCatalog(m.id).length >= OPTION_COUNT);

/** Topics Party Trivia can use: anything with a trivia bank. */
const TRIVIA_TOPICS = CATEGORIES.filter((c) => !c.hidden && hasTrivia(c.id));

/** What a game can be played from: topics, decks, or nothing (Mafia, Loadout). */
export function topicOptions(format: FormatId): TopicOption[] {
  switch (format) {
    case "imposter": return IMPOSTER_TOPICS.map((t) => ({ id: t.id, title: category(t.id)?.title ?? t.title }));
    case "partytrivia":
    case "toprung": return TRIVIA_TOPICS.map((t) => ({ id: t.id, title: t.title }));
    case "vowelplay":
    case "vowelparty": return VOWEL_TOPICS.map((t) => ({ id: t.id, title: t.title }));
    case "pecking": return PECKING_META.map((m) => ({ id: m.id, title: m.title, blurb: `${m.size} items · ${m.source} · as of ${m.asOf}` }));
    case "npat": return [
      ...NPAT_SETS.map((s) => ({ id: s.id, title: s.title, blurb: s.categories.map((c) => categoryOf(c)?.title ?? c).join(", ") })),
      { id: QUESTIONS_POOL, title: "Questions", blurb: "One open question a round, each with its own letter" },
    ];
    case "sayless": return SAY_DECKS.map((d) => ({ id: d.id, title: d.title, blurb: d.blurb }));
    case "vote": return DECKS.map((d) => ({ id: d.id, title: d.title, blurb: d.blurb }));
    case "insync": return INSYNC_DECKS.map((d) => ({ id: d.id, title: d.title, blurb: d.blurb }));
    case "dodge": return DODGE_DECKS.map((d) => ({ id: d.id, title: d.title, blurb: `${d.blurb} ${d.categories.length} categories.` }));
    case "degrees": return CHAIN_TOPICS.map((t) => ({ id: t.id, title: t.of }));
    case "mindlink": return [{ id: MINDLINK_POOL, title: poolTitleFor("mindlink", MINDLINK_POOL) }]; // no topic: one fixed word source
    case "turncoat": return [{ id: TURNCOAT_POOL, title: poolTitleFor("turncoat", TURNCOAT_POOL) }]; // no topic: one question bank
    case "punchline": return [{ id: PUNCH_POOL, title: poolTitleFor("punchline", PUNCH_POOL) }]; // no topic: one card bank
    case "tallorder": return [{ id: TALL_POOL, title: poolTitleFor("tallorder", TALL_POOL) }]; // no topic: one question deck
    case "bluff": return [{ id: BLUFF_POOL, title: poolTitleFor("bluff", BLUFF_POOL) }]; // no topic: one fact deck
    case "mafia":
    case "loadout": return [];
    default: return CATEGORIES.filter((c) => !c.hidden && formatsFor(c.id).includes(format)).map((c) => ({ id: c.id, title: c.title }));
  }
}

/** A game with exactly one topic option (Mind Link, Turncoat) plays from it with no choice to make, so the lineup hides its picker. */
export function fixedTopic(format: FormatId): TopicOption | null {
  const opts = topicOptions(format);
  return opts.length === 1 ? opts[0]! : null;
}

/** Drafts play from one topic; party games can mix several. */
export const singleTopic = (format: FormatId) => !["imposter", "vote", "insync", "partytrivia", "pecking", "sayless", "vowelplay", "vowelparty", "dodge", "toprung", "mindlink", "degrees", "turncoat", "punchline", "tallorder", "bluff"].includes(format);

/** The topic a game's setup starts on when nothing else applies. */
export function defaultTopic(format: FormatId): string | null {
  if (format === "mafia") return "mafia";
  const ids = topicOptions(format).map((o) => o.id);
  if (format === "imposter" && ids.includes("superheroes")) return "superheroes";
  if (format === "insync" && ids.includes("friends")) return "friends";
  if (singleTopic(format)) return CATEGORIES.find((c) => formatsFor(c.id).includes(format))?.id ?? ids[0] ?? null;
  return ids[0] ?? null;
}

/**
 * The topics a game's setup opens with. A planned tournament game opens on the host's picks for its slot; with none,
 * the format's own default, never the last game's topics. Outside a tournament, the room's last mix when it still fits.
 */
export function startPools(format: FormatId, slotPools: string[] | null | undefined, lastPools: string[], inTournament: boolean): string[] {
  if (format === "mafia") return ["mafia"];
  const ids = topicOptions(format).map((o) => o.id);
  if (!ids.length) return []; // nothing to pick from (Loadout): its setup chooses for itself
  const fit = (pools: string[] | null | undefined) => [...new Set(pools ?? [])].filter((p) => ids.includes(p));
  // A community deck planned for this game plays alone, in a game that takes decks.
  const deck = (slotPools ?? []).find(isPick);
  if (deck && deckKindFor(format)) return [deck];
  const slot = fit(slotPools);
  if (slot.length) return singleTopic(format) ? slot.slice(0, 1) : slot;
  if (!inTournament) {
    const last = fit(lastPools);
    if (last.length) return singleTopic(format) ? last.slice(0, 1) : last;
  }
  const d = defaultTopic(format);
  return d ? [d] : [];
}

/** A slot's topics as one short line ("Villains", "Superheroes and Villains"), or null when unset. */
export function topicTitle(format: FormatId, pools: string[] | null | undefined, decks: { id: string; title: string }[] = []): string | null {
  if (!pools?.length) return null;
  const opts = [...topicOptions(format), ...decks];
  return mixTitle(pools.map((p) => opts.find((o) => o.id === p)?.title ?? (isPick(p) ? "Community deck" : p)));
}

/** Party games the host sets up on PartySetup (every party format); drafts use SetupScreen. */
export const usesPartySetup = (format: string): format is Extract<FormatId, "imposter" | "vote" | "insync" | "partytrivia" | "mafia" | "vowelplay" | "vowelparty" | "pecking" | "sayless" | "npat" | "dodge" | "toprung" | "mindlink" | "degrees" | "turncoat" | "punchline" | "tallorder" | "bluff"> =>
  PARTY_FORMATS.has(format as FormatId);
