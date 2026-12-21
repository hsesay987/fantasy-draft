// Six Degrees pairs dealt live from a topic's records, to the player's settings: how hard, which years, which team. Rooms
// and solo practice both deal here; the daily keeps its own fixed list (scripts/easeChainDaily.mjs builds it to the
// Normal rules).
import { next, shuffle } from "../rng";
import { plainName, shortestChain, type ChainGraph, type ChainPerson } from "./rules";

export type ChainLevel = "easy" | "normal" | "hard";
export const CHAIN_LEVELS: { id: ChainLevel; title: string; blurb: string }[] = [
  { id: "easy", title: "Easy", blurb: "Only the most famous names, one person between them, and their careers overlap." },
  { id: "normal", title: "Normal", blurb: "Well-known names, two or three links apart, from the same era." },
  { id: "hard", title: "Hard", blurb: "Anyone in the records, three or four links apart, from any era." },
];
/** 0 is all time; otherwise both people were still playing or acting in that year or later. */
export const CHAIN_ERAS = [0, 1980, 2000, 2010] as const;
export const eraName = (era: number) => (era ? `${era} on` : "All time");

/** What a player asked for. `team` is a team's or club's name, sports topics only. */
export type ChainPick = { level?: ChainLevel; era?: number; team?: string };
export type ChainPair = { a: string; b: string; best: string[] };

/** Fewest and most links between the two. */
export const LEVEL_LINKS: Record<ChainLevel, readonly [number, number]> = { easy: [2, 2], normal: [2, 3], hard: [3, 4] };
/** Most years between the end of one career and the start of the other. Negative overlap is fine. */
const LEVEL_GAP: Record<ChainLevel, number> = { easy: 0, normal: 10, hard: Infinity };
/** How far down a team's roster, best known first, each level reaches. */
const TEAM_DEPTH: Record<ChainLevel, number> = { easy: 25, normal: 60, hard: Infinity };
/** Hard reaches this far down the whole topic, best known first. */
const HARD_DEPTH = 2000;

export const levelOf = (x: unknown): ChainLevel => (x === "easy" || x === "hard" ? x : "normal");
export const eraOf = (x: unknown): number => ((CHAIN_ERAS as readonly unknown[]).includes(x) ? (x as number) : 0);

const memo = new WeakMap<ChainGraph, { known: number[]; daily: Set<string>; teams: string[] }>();
function facts(g: ChainGraph) {
  let f = memo.get(g);
  if (!f) {
    const ids = g.file.known ?? [...g.file.daily, ...g.file.practice].flat();
    const known = [...new Set(ids.map((id) => g.at.get(id)).filter((i): i is number => i !== undefined))].sort((x, y) => x - y);
    const size = new Map<number, number>();
    for (const [team] of g.file.groups) size.set(team, (size.get(team) ?? 0) + 1);
    const teams = g.file.kind === "film" ? [] : [...size].sort((x, y) => y[1] - x[1]).map(([t]) => g.file.teams[t]!);
    f = { known, daily: new Set(g.file.daily.map(pairKey)), teams };
    memo.set(g, f);
  }
  return f;
}
/** The same for either order. */
export const pairKey = ([a, b]: readonly [string, string]) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Teams or clubs to pick from, most seasons in the records first. None for film and TV. */
export const teamsOf = (g: ChainGraph): string[] => facts(g).teams;
export function searchTeams(g: ChainGraph, typed: string, limit = 6): string[] {
  const q = plainName(typed).split(" ").filter(Boolean);
  if (!q.length) return [];
  return teamsOf(g).filter((t) => { const w = plainName(t).split(" "); return q.every((x) => w.some((y) => y.startsWith(x))); }).slice(0, limit);
}

/** Who a pair may start and end with, best known first. */
export function endsFor(g: ChainGraph, pick: ChainPick): number[] {
  const level = levelOf(pick.level), era = eraOf(pick.era), people = g.file.people;
  const inEra = (i: number) => !era || people[i]![3] >= era;
  if (pick.team) {
    const t = g.file.teams.indexOf(pick.team);
    if (t < 0 || g.file.kind === "film") return [];
    const roster = new Set<number>();
    for (const [team, , who] of g.file.groups) if (team === t) for (const p of who) roster.add(p);
    return [...roster].filter(inEra).sort((x, y) => x - y).slice(0, TEAM_DEPTH[level]);
  }
  if (level === "hard") return people.slice(0, HARD_DEPTH).map((_, i) => i).filter(inEra);
  const known = facts(g).known.filter(inEra);
  return level === "easy" ? known.slice(0, Math.max(30, Math.ceil(known.length / 3))) : known;
}

/** Everyone up to `most` links from `from`, and how many links away. */
function around(g: ChainGraph, from: number, most: number): Map<number, number> {
  const dist = new Map([[from, 0]]), seen = new Set<number>(), queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i]!, d = dist.get(u)!;
    if (d >= most) break;
    for (const grp of g.groupsOf[u]!) {
      if (seen.has(grp)) continue;
      seen.add(grp);
      for (const v of g.file.groups[grp]![2]) if (!dist.has(v)) { dist.set(v, d + 1); queue.push(v); }
    }
  }
  return dist;
}

/** Years from the end of one career to the start of the other; 0 or less when they overlap. */
export const yearsApart = (p: ChainPerson, q: ChainPerson) => Math.max(p[2], q[2]) - Math.min(p[3], q[3]);

/**
 * Up to `count` pairs to the settings, nobody in two of them. Never one of the daily's pairs, so practice can't give it
 * away. Pairs `avoid` says yes to (already played) are used only when nothing else is left.
 */
export function dealPairs(g: ChainGraph, pick: ChainPick, count: number, seed: number, avoid: (key: string) => boolean = () => false): ChainPair[] {
  const level = levelOf(pick.level), [few, most] = LEVEL_LINKS[level], gap = LEVEL_GAP[level];
  const ends = endsFor(g, pick), daily = facts(g).daily, people = g.file.people;
  const [order, s0] = shuffle(ends, seed);
  let s = s0;
  const used = new Set<number>(), out: ChainPair[] = [];
  for (const late of [false, true]) {
    // Each try is one search through the records: enough to fill the rounds, never enough to stall a server.
    let tries = 0;
    for (const a of order) {
      if (out.length >= count || tries > count * 4 + 8) break;
      if (used.has(a)) continue;
      tries++;
      const dist = around(g, a, most), pa = people[a]!;
      const fits = ends.filter((b) => {
        const d = dist.get(b);
        if (b === a || used.has(b) || d === undefined || d < few || yearsApart(pa, people[b]!) > gap) return false;
        const key = pairKey([pa[0], people[b]![0]]);
        return !daily.has(key) && avoid(key) === late;
      });
      if (!fits.length) continue;
      const [r, ns] = next(s);
      s = ns;
      const b = fits[Math.floor(r * fits.length)]!, ids: [string, string] = r < 0.5 ? [pa[0], people[b]![0]] : [people[b]![0], pa[0]];
      out.push({ a: ids[0], b: ids[1], best: shortestChain(g, ids[0], ids[1])! });
      used.add(a).add(b);
    }
  }
  return out;
}

/** A pair someone typed: the shortest chain, or why it won't do. */
export function checkPair(g: ChainGraph, a: string, b: string, most: number): { best: string[] } | { error: string } {
  const pa = g.file.people[g.at.get(a) ?? -1], pb = g.file.people[g.at.get(b) ?? -1];
  if (!pa || !pb) return { error: "Pick both people from the list" };
  if (a === b) return { error: "Pick two different people" };
  const best = shortestChain(g, a, b);
  if (!best || best.length - 1 > most) return { error: `${pa[1]} and ${pb[1]} aren't linked within ${most} links in our records` };
  if (best.length - 1 < 2) return { error: `${pa[1]} and ${pb[1]} are linked directly. Pick two who need someone in between` };
  return { best };
}
