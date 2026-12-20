// Starting a community game: here on this device, or as a room's next game. Shared by a game's page, the results
// screen and the room lobby, so a pool plays the same from all three.
import { customKind, customSetup, isCustomPool, POOL_PREFIX, type CustomGameData } from "../topicDraft/custom";
import { newSeed } from "../topicDraft/rng";
import type { FormatId, GameSetup } from "../play/types";

export const slugOfPool = (pool: string): string | null => (isCustomPool(pool) ? pool.slice(POOL_PREFIX.length) : null);
/** Which of a draft pool's lenses a mission is: "lens-2" is 2. */
export const lensOf = (missionId: string): number => Number(/^lens-(\d+)$/.exec(missionId)?.[1] ?? 0);

export function localCommunityGame(data: CustomGameData, slug: string, play: { format: FormatId; players: string[]; aiPlayers: string[]; lens: number }): GameSetup {
  const seed = newSeed();
  return customSetup(data, slug, { ...play, seed, id: `custom-${slug}-${seed}` });
}

/** What a room needs to play a draft pool. The server loads the pool itself, so this names it and nothing more. */
export function roomDraftSetup(slug: string, format: FormatId, lens = 0, mystery = false): GameSetup {
  const pool = `${POOL_PREFIX}${slug}`;
  return { format, pool, pools: [pool], mission: { id: `lens-${lens}` }, mystery, opts: {} } as unknown as GameSetup;
}

/** The games a draft pool can be played as. */
export const draftFormats = (): FormatId[] => customKind("draft")!.formats;

const PLAYED = "toppic:community-played";
export function playedSlugs(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PLAYED) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
/** Remembers the last 50 played here, newest first, so "what next" leads with something new. */
export function rememberPlayed(slug: string) {
  try { localStorage.setItem(PLAYED, JSON.stringify([slug, ...playedSlugs().filter((s) => s !== slug)].slice(0, 50))); } catch { /* storage unavailable */ }
}

/** What to offer next: not this one, the same kind first, and ones already played last. Keeps the given order otherwise. */
export function nextUp<T extends { slug: string; kind: string }>(games: T[], now: { slug: string; kind?: string }, played: string[], max = 4): T[] {
  const rank = (g: T) => (played.includes(g.slug) ? 2 : 0) + (g.kind === now.kind ? 0 : 1);
  const seen = new Set([now.slug]);
  return games.filter((g) => !seen.has(g.slug) && !!seen.add(g.slug)).map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i).slice(0, max).map((x) => x.g);
}
