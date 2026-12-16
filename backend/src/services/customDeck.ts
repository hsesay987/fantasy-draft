// Community decks in rooms: a room game may use the pool `custom:<slug>` for Vote, In Sync, Say Less, Dodge or NPAT
// questions, Party Trivia or Top Rung may play a Summit board, and the draft games may play a draft pool.
// The server loads the published deck here and hands it to the room as `setup.custom`; clients never send its contents.
import { checkCustom, customDeck, customQuiz, customText, type CustomKind, type SetupCustom } from "../shared/topicDraft/custom";
import type { QuizData } from "../shared/topicDraft/trivia/types";
import type { FormatId } from "../shared/play/types";
import type { CustomStore } from "./customGames.service";

const DECK_KIND: Partial<Record<FormatId, CustomKind>> = { vote: "vote", insync: "insync", sayless: "sayless", dodge: "dodge", npat: "npat", partytrivia: "summit", toprung: "summit", snake: "draft", spin: "draft", auction: "draft", blind: "draft", keep: "draft" };
const POOL = /^custom:([a-z0-9]{8})$/;

/** True when `pool` names a community deck and `format` is a game that can play one. */
export const isCustomDeckPool = (format: FormatId, pool: unknown): pool is string => !!DECK_KIND[format] && typeof pool === "string" && POOL.test(pool);
/** The share code in a custom pool id. */
export const customSlugOf = (pool: string) => POOL.exec(pool)?.[1] ?? null;

export const NOT_PUBLISHED = "That community deck isn't published";
export const WRONG_GAME = "That community deck is for a different game";
export const PRIVATE_ONLY = "A deck you haven't published can only be played in a private room.";

/**
 * Load a published deck for a room game, checked again with the shared rules so stored rows can't smuggle in junk.
 * A Summit board also comes back as `quiz`: the room keeps its questions in the setup's quiz, where the trivia games
 * already read them and every snapshot leaves them out; `custom` carries only the board's name.
 * `owner` is the signed-in host: their own deck may be played before it is published (a game prepared for their group),
 * and comes back marked `unpublished` so it stays out of public rooms.
 */
export async function loadCustomDeck(store: CustomStore, format: FormatId, pool: string, owner?: string): Promise<{ ok: true; custom: SetupCustom; quiz?: QuizData; text?: string[] } | { ok: false; error: string }> {
  const slug = customSlugOf(pool);
  const row = slug ? await store.bySlug(slug) : null;
  const own = !!row && !!owner && row.authorId === owner && row.status === "draft";
  if (!row || (row.status !== "published" && !own)) return { ok: false, error: NOT_PUBLISHED };
  if (row.kind !== DECK_KIND[format]) return { ok: false, error: WRONG_GAME };
  const checked = checkCustom({ kind: row.kind, title: row.title, description: row.description, content: row.content });
  if (!checked.ok) return { ok: false, error: NOT_PUBLISHED };
  const quiz = checked.data.kind === "summit" ? customQuiz(checked.data) : undefined;
  const custom: SetupCustom = { ...customDeck(checked.data, row.slug), ...(row.mature ? { mature: true } : {}), ...(own ? { unpublished: true as const } : {}) };
  // An unpublished deck never went through the publish check, so the caller checks its words (`text`) before play.
  return { ok: true, custom, ...(quiz ? { quiz } : {}), ...(own ? { text: customText(checked.data) } : {}) };
}
