// "Draft characters or shows": topics that come in two catalogs, the people and the titles they appear in.
// Setup shows a switch for these, the way the old Cartoon stat draft did.

import { getCatalog } from "../topicDraft/catalogs";

export type DraftPair = { characters: string; shows: string; showsLabel: string };

export const DRAFT_PAIRS: DraftPair[] = [
  { characters: "cartoons", shows: "cartoon-shows", showsLabel: "Shows" },
  { characters: "anime", shows: "anime-series", showsLabel: "Series" },
  { characters: "movies", shows: "films", showsLabel: "Films" },
  { characters: "tv-characters", shows: "shows", showsLabel: "Shows" },
  { characters: "superheroes", shows: "superhero-titles", showsLabel: "Films & shows" },
];

export function pairFor(pool: string): { side: "characters" | "shows"; other: string; pair: DraftPair } | null {
  for (const pair of DRAFT_PAIRS) {
    if (pair.characters === pool) return { side: "characters", other: pair.shows, pair };
    if (pair.shows === pool) return { side: "shows", other: pair.characters, pair };
  }
  return null;
}

const UNIVERSE_POOLS = new Set(["superheroes", "villains", "heroes-villains", "superhero-titles"]);
const GENRE_POOLS = new Set(["films", "shows", "movies", "cartoon-shows", "anime-series"]);

/** What a topic's `universe` is, for the wheel's "show" key: a show, a comic universe or a genre. */
export const showLabel = (pool: string) => (UNIVERSE_POOLS.has(pool) ? "Universe" : GENRE_POOLS.has(pool) ? "Genre" : "Show");

// "Draft within one show": character topics whose `universe` is a show. Setup lists the shows deep enough to fill two
// full teams with picks to spare, and drafting one sets the universe filter to just that show.
const SHOW_DRAFT_POOLS = new Set(["anime", "cartoons", "tv-characters"]);
/** Characters a show needs before it can be drafted on its own. */
export const DEEP_SHOW = 12;

/** Shows in this topic that can be drafted on their own, biggest first. */
export function deepShows(pool: string): string[] {
  if (!SHOW_DRAFT_POOLS.has(pool)) return [];
  const count = new Map<string, number>();
  for (const i of getCatalog(pool)) count.set(i.universe, (count.get(i.universe) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= DEEP_SHOW).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([u]) => u);
}
