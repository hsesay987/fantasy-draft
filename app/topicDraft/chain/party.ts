// Six Degrees in a room: the settings, and the pairs the server deals.
import { shuffle } from "../rng";
import { shortestChain, type ChainGraph } from "./rules";

/** The name's promise: a room chain has six links at most. (The daily allows more.) */
export const PARTY_LINKS = 6;
export const CHAIN_ROUNDS = [3, 5, 8] as const;
export const CHAIN_SECONDS = [60, 90, 120] as const;
/** Pairs this far apart fit a short clock. */
const NEAR = 2, FAR = 3;

/** `best` is one shortest chain, both ends included. */
export type ChainDeal = { topic: string; a: string; b: string; best: string[] };

/** One pair a round from the topic's practice list, so the daily is never given away. Pairs in `avoid` come last. */
export function dealChains(topic: string, g: ChainGraph, rounds: number, avoid: string[], seed: number): ChainDeal[] {
  const [mixed] = shuffle(g.file.practice, seed);
  const seen = new Set(avoid), key = ([a, b]: [string, string]) => `dc:${topic}:${a}:${b}`;
  const deals: ChainDeal[] = [];
  for (const [a, b] of [...mixed.filter((p) => !seen.has(key(p))), ...mixed.filter((p) => seen.has(key(p)))]) {
    if (deals.length >= rounds) break;
    const best = shortestChain(g, a, b);
    if (best && best.length - 1 >= NEAR && best.length - 1 <= FAR) deals.push({ topic, a, b, best });
  }
  return deals;
}

/** A room that picked more than one topic: the topics take turns, round by round. */
export function dealMixed(topics: { topic: string; g: ChainGraph }[], rounds: number, avoid: string[], seed: number): ChainDeal[] {
  const each = topics.map(({ topic, g }, i) => dealChains(topic, g, rounds, avoid, seed + i));
  const out: ChainDeal[] = [];
  for (let r = 0; out.length < rounds && each.some((d) => d.length > r); r++) for (const d of each) if (d[r] && out.length < rounds) out.push(d[r]!);
  return out;
}
