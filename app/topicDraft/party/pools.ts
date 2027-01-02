// Party games can mix several topics or decks. These helpers name the valid ids for a format and build the shared title.
import type { FormatId } from "../../play/types";
import { CATALOG_META, getCatalog } from "../catalogs";
import { OPTION_COUNT } from "../formats/imposter";
import { TRIVIA_POOLS } from "../trivia/pools";
import { DECKS, deckOf } from "./decks";
import { INSYNC_DECKS, insyncDeckOf } from "./insyncDecks";
import { mixTitle } from "./mixTitle";
import { SAY_DECK_IDS, sayDeckOf } from "../sayless/decks";
import { NPAT_SETS, categoryOf, setOf } from "../npat/categories";
import { QUESTIONS_POOL } from "../npat/questions";
import { PECKING_META } from "../pecking/meta";
import { CHAIN_TOPICS } from "../chain/topics";
import { DODGE_DECK_IDS, dodgeDeckOf } from "../dodge/decks";
import { VOWEL_TOPICS, vowelTopicTitle } from "./vowelTopics";
import { TURNCOAT_POOL } from "../turncoat/questions";
import { PUNCH_POOL } from "../punchline/cards";
import { TALL_POOL } from "../formats/tallorder";
import { BLUFF_POOL } from "../bluff/types";
import { ASK_POOL } from "../imposter/asks";

/** Mind Link's one pool: it has no topic, its words come from the Say Less easy and medium decks. */
export const MINDLINK_POOL = "words";

/** Character catalogs big enough for Imposter: a secret plus look-alikes to guess from. */
export const imposterTopicIds = (): string[] => CATALOG_META.filter((m) => m.kind === "character" && getCatalog(m.id).length >= OPTION_COUNT).map((m) => m.id);

/** Every valid pool id for a party format (`[]` for Mafia and for formats that are not party games). */
export function poolIdsFor(format: FormatId): string[] {
  switch (format) {
    case "imposter": return imposterTopicIds();
    case "vote": return DECKS.map((d) => d.id);
    case "insync": return INSYNC_DECKS.map((d) => d.id);
    case "partytrivia":
    case "toprung": return [...TRIVIA_POOLS];
    case "vowelplay":
    case "vowelparty": return VOWEL_TOPICS.map((t) => t.id);
    case "pecking": return PECKING_META.map((m) => m.id);
    case "sayless": return [...SAY_DECK_IDS];
    case "npat": return [...NPAT_SETS.map((x) => x.id), QUESTIONS_POOL]; // "questions": question style
    case "dodge": return [...DODGE_DECK_IDS];
    case "degrees": return CHAIN_TOPICS.map((t) => t.id);
    case "mindlink": return [MINDLINK_POOL]; // no topic: one fixed word source
    case "turncoat": return [TURNCOAT_POOL]; // no topic: one question bank
    case "punchline": return [PUNCH_POOL]; // no topic: one card bank
    case "tallorder": return [TALL_POOL]; // no topic: one question deck
    case "bluff": return [BLUFF_POOL]; // no topic: one fact deck
    default: return [];
  }
}

/** The display title of one pool id for a format. */
export function poolTitleFor(format: FormatId, id: string): string {
  switch (format) {
    case "vote": return deckOf(id)?.title ?? id;
    case "insync": return insyncDeckOf(id)?.title ?? id;
    case "vowelplay":
    case "vowelparty": return vowelTopicTitle(id);
    case "pecking": return PECKING_META.find((m) => m.id === id)?.title ?? id;
    case "sayless": return sayDeckOf(id)?.title ?? id;
    case "dodge": return dodgeDeckOf(id)?.title ?? id;
    case "degrees": return CHAIN_TOPICS.find((t) => t.id === id)?.of ?? id;
    case "mindlink": return id === MINDLINK_POOL ? "Everyday words" : id;
    case "turncoat": return id === TURNCOAT_POOL ? "Everyday dilemmas" : id;
    case "punchline": return id === PUNCH_POOL ? "Classic cards" : id;
    case "tallorder": return id === TALL_POOL ? "Ten-word questions" : id;
    case "bluff": return id === BLUFF_POOL ? "Strange but true" : id;
    case "imposter": return id === ASK_POOL ? "Questions" : CATALOG_META.find((m) => m.id === id)?.title ?? id;
    case "npat": return id === QUESTIONS_POOL ? "Questions" : id.startsWith("cat:") ? categoryOf(id.slice(4))?.title ?? id : setOf(id)?.title ?? id;
    default: return CATALOG_META.find((m) => m.id === id)?.title ?? id;
  }
}

export { mixTitle };
