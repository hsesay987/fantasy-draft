// Six Degrees in a room: the settings, and the pairs the server deals.
import { dealPairs, pairKey, type ChainPick } from "./deal";
import type { ChainGraph } from "./rules";

/** The name's promise: a room chain has six links at most. (The daily allows more.) */
export const PARTY_LINKS = 6;
export const CHAIN_ROUNDS = [3, 5, 8] as const;
export const CHAIN_SECONDS = [60, 90, 120] as const;
/** `best` is one shortest chain, both ends included. `host`: the host typed this pair in, so the host knows both ends. */
export type ChainDeal = { topic: string; a: string; b: string; best: string[]; host?: true };

/** One pair a round to the room's settings, never one of the daily's. Pairs in `avoid` come last. */
export function dealChains(topic: string, g: ChainGraph, rounds: number, avoid: string[], seed: number, pick: ChainPick = {}): ChainDeal[] {
  const seen = new Set(avoid.filter((k) => k.startsWith(`dc:${topic}:`)).map((k) => pairKey(k.split(":").slice(2, 4) as [string, string])));
  return dealPairs(g, pick, rounds, seed, (key) => seen.has(key)).map((p) => ({ topic, ...p }));
}

/** A room that picked more than one topic: the topics take turns, round by round. */
export function dealMixed(topics: { topic: string; g: ChainGraph }[], rounds: number, avoid: string[], seed: number, pick: ChainPick = {}): ChainDeal[] {
  const each = topics.map(({ topic, g }, i) => dealChains(topic, g, rounds, avoid, seed + i, pick));
  const out: ChainDeal[] = [];
  for (let r = 0; out.length < rounds && each.some((d) => d.length > r); r++) for (const d of each) if (d[r] && out.length < rounds) out.push(d[r]!);
  return out;
}
