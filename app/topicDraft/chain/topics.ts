// Six Degrees' topics. One import() each, so a page only ever downloads the topic being played: never import a data
// file, or a built graph, statically.
import { buildGraph, type ChainFile, type ChainGraph } from "./rules";

/** `of` finishes the game's name: Six Degrees of Basketball. `ask` and `rule` finish "Who played with X?" and "Name a
 * teammate of the last player each time: same team, same season." */
export type ChainTopic = { id: string; title: string; of: string; person: string; mate: string; miss: string; ask: string; rule: string };
export const CHAIN_TOPICS: ChainTopic[] = [
  { id: "nba", title: "NBA", of: "Basketball", person: "player", mate: "teammate", miss: "No shared team-season in our records", ask: "played with", rule: "same team, same season" },
  { id: "film", title: "Film", of: "Film", person: "actor", mate: "co-star", miss: "No film together in our records", ask: "was in a film with", rule: "in the cast of the same film" },
  { id: "nfl", title: "NFL", of: "Football", person: "player", mate: "teammate", miss: "No shared team-season in our records", ask: "played with", rule: "same team, same season" },
  { id: "soccer", title: "Soccer", of: "Soccer", person: "player", mate: "teammate", miss: "No shared club season in our records", ask: "played with", rule: "same club, same season; national teams don't count" },
  { id: "tv", title: "TV", of: "TV", person: "actor", mate: "co-star", miss: "No show together in our records of main casts", ask: "was in a show with", rule: "in the main cast of the same show; guest roles don't count" },
];

const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  nba: () => import("./data/nba.json"),
  film: () => import("./data/film.json"),
  nfl: () => import("./data/nfl.json"),
  soccer: () => import("./data/soccer.json"),
  tv: () => import("./data/tv.json"),
};
const loaded = new Map<string, Promise<ChainGraph>>();
const ready = new Map<string, ChainGraph>();
/** A topic already loaded, for code that cannot wait. */
export const chainIfLoaded = (topic: string): ChainGraph | undefined => ready.get(topic);

export function loadChain(topic: string): Promise<ChainGraph> {
  const load = Object.hasOwn(LOADERS, topic) ? LOADERS[topic] : undefined;
  if (!load) return Promise.reject(new Error(`No Six Degrees topic ${topic}`));
  let g = loaded.get(topic);
  if (!g) {
    g = load().then((m) => buildGraph((m.default ?? m) as ChainFile));
    g.then((x) => ready.set(topic, x), () => loaded.delete(topic)); // a failed download can be tried again
    loaded.set(topic, g);
  }
  return g;
}
