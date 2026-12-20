// Six Degrees' topics. One import() each, so a page only ever downloads the topic being played: never import a data
// file, or a built graph, statically.
import { buildGraph, type ChainFile, type ChainGraph } from "./rules";

/** `of` finishes the game's name: Six Degrees of Basketball. */
export type ChainTopic = { id: string; title: string; of: string; person: string; mate: string; miss: string };
export const CHAIN_TOPICS: ChainTopic[] = [
  { id: "nba", title: "NBA", of: "Basketball", person: "player", mate: "teammate", miss: "No shared team-season in our records" },
];

const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  nba: () => import("./data/nba.json"),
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
