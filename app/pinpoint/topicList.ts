// Pinpoint's topics and saved runs, without the facts or the catalogs, for the pages that only list topics.
import { CATEGORIES } from "../play/categories";

/** Topics with real facts for enough picks to make a fair daily puzzle. A test checks this list against the facts. */
const IDS = new Set([
  "superheroes", "villains", "anime", "pokemon", "videogames", "disney", "movies", "history",
  "football", "films", "shows", "nba", "food", "geography", "flags", "books",
  "music", "mythology", "animals", "celebrities", "nfl", "football-clubs", "cartoon-shows", "anime-series",
  "desserts",
]);
export const PINPOINT_TOPICS = CATEGORIES.filter((c) => !c.hidden && IDS.has(c.id));

export type PinpointRun = { guesses: string[]; over: boolean; won: boolean };
const key = (pool: string, day: number) => `toppic:pinpoint:${pool}:${day}`;

export function loadPinpoint(pool: string, day: number): PinpointRun | null {
  try {
    const raw = localStorage.getItem(key(pool, day));
    return raw ? (JSON.parse(raw) as PinpointRun) : null;
  } catch {
    return null;
  }
}

export function savePinpoint(pool: string, day: number, run: PinpointRun) {
  try {
    localStorage.setItem(key(pool, day), JSON.stringify(run));
  } catch {
    /* storage unavailable */
  }
}
