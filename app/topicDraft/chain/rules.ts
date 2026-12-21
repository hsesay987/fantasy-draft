// Six Degrees of…: link two people one step at a time through what they shared (a team in a season, a film's cast), in as
// few links as you can. Pure rules over one topic file; the API runs the same code to score a finished chain.

/** [id, name, first season, last season] (for films, first and last film year); best-known first, so they come up first in a search. */
export type ChainPerson = [id: string, name: string, from: number, to: number];
/** [index into `teams`, season, indexes into `people`]. A season is the year it ended: 2003 is 2002-03. For films a group is
 * one film's cast: `teams` holds the titles, best-known first, and the season is the year it came out. TV is the same: one
 * show's main cast, and the year it started. */
export type ChainGroup = [team: number, season: number, who: number[]];
export type ChainFile = { topic: string; /** "film": groups are casts of films or shows, not team-seasons. "year": a season is one calendar year, as in the NFL. */ kind?: "film" | "year"; people: ChainPerson[]; teams: string[]; groups: ChainGroup[]; daily: [string, string][]; practice: [string, string][]; /** The well-known people pairs may start and end with, best known first. Older files leave it out: then everyone in `daily` and `practice`. */ known?: string[] };
export type ChainGraph = { file: ChainFile; at: Map<string, number>; groupsOf: number[][]; words: string[][] };

/** A chain this long is lost, not long: undo instead. Keeps a saved result small too. */
export const MAX_LINKS = 20;
/** Day 1 of the daily. */
export const CHAIN_START = Date.UTC(2026, 11, 20);

export const plainName = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function buildGraph(file: ChainFile): ChainGraph {
  const groupsOf: number[][] = file.people.map(() => []);
  file.groups.forEach(([, , who], g) => { for (const p of who) groupsOf[p]!.push(g); });
  return { file, at: new Map(file.people.map((p, i) => [p[0], i])), groupsOf, words: file.people.map((p) => plainName(p[1]).split(" ")) };
}

export const personOf = (g: ChainGraph, id: string): ChainPerson | undefined => g.file.people[g.at.get(id) ?? -1];

/** "2002-03" for the season that ended in 2003. */
export const seasonName = (end: number) => `${end - 1}-${String(end % 100).padStart(2, "0")}`;

/** The years someone is in the records: "1994 to 2019". */
export function spanOf(g: ChainGraph, p: ChainPerson): string {
  const from = g.file.kind ? p[2] : Number(seasonName(p[2]).slice(0, 4));
  return from === p[3] ? String(from) : `${from} to ${p[3]}`;
}

/** What two people shared, as the reason shown on a link: the team they had most seasons on, or their best-known film
 * or show ("Heat (1995)"). Null when nothing links them. */
export function linkReason(g: ChainGraph, a: string, b: string): string | null {
  const x = g.at.get(a), y = g.at.get(b);
  if (x === undefined || y === undefined || x === y) return null;
  const mine = new Set(g.groupsOf[y]);
  if (g.file.kind === "film") {
    const both = g.groupsOf[x]!.filter((i) => mine.has(i));
    if (!both.length) return null;
    const [film, year] = both.map((i) => g.file.groups[i]!).reduce((p, q) => (q[0] < p[0] ? q : p));
    return `${g.file.teams[film]} (${year})`;
  }
  const by = new Map<number, number[]>();
  for (const i of g.groupsOf[x]!) if (mine.has(i)) { const [team, season] = g.file.groups[i]!; by.set(team, [...(by.get(team) ?? []), season]); }
  if (!by.size) return null;
  const [team, seasons] = [...by].sort((p, q) => q[1].length - p[1].length)[0]!;
  const first = Math.min(...seasons), last = Math.max(...seasons), when = g.file.kind === "year" ? String : seasonName;
  return `${g.file.teams[team]}, ${first === last ? when(first) : `${when(first)} to ${when(last)}`}`;
}
export const linked = (g: ChainGraph, a: string, b: string) => linkReason(g, a, b) !== null;

/** One shortest chain between two people, both ends included, through the best-known people there are. Null when none exists. */
export function shortestChain(g: ChainGraph, a: string, b: string): string[] | null {
  const start = g.at.get(a), end = g.at.get(b);
  if (start === undefined || end === undefined) return null;
  const dist = new Map([[end, 0]]), seen = new Set<number>(), queue = [end];
  for (let i = 0; i < queue.length && !dist.has(start); i++) {
    for (const grp of g.groupsOf[queue[i]!]!) {
      if (seen.has(grp)) continue;
      seen.add(grp);
      for (const p of g.file.groups[grp]![2]) if (!dist.has(p)) { dist.set(p, dist.get(queue[i]!)! + 1); queue.push(p); }
    }
  }
  if (!dist.has(start)) return null;
  const path = [start];
  while (path.at(-1) !== end) {
    const here = path.at(-1)!, want = dist.get(here)! - 1;
    path.push(Math.min(...g.groupsOf[here]!.flatMap((i) => g.file.groups[i]![2]).filter((p) => dist.get(p) === want)));
  }
  return path.map((i) => g.file.people[i]![0]);
}

/** People whose name matches what was typed: every typed word starts a word of the name. Never hints at who links. */
export function searchPeople(g: ChainGraph, typed: string, limit = 6): ChainPerson[] {
  const q = plainName(typed).split(" ").filter(Boolean);
  if (q.join("").length < 2) return [];
  const exact = q.join(" "), hits: ChainPerson[] = [], first: ChainPerson[] = [];
  for (let i = 0; i < g.words.length; i++) {
    const w = g.words[i]!;
    if (w.join(" ") === exact) first.push(g.file.people[i]!);
    else if (hits.length < limit && q.every((t) => w.some((x) => x.startsWith(t)))) hits.push(g.file.people[i]!);
  }
  return [...first, ...hits].slice(0, limit);
}

export type ChainRun = { a: string; b: string; chain: string[]; misses: number; over: boolean; won: boolean };
export const startChain = ([a, b]: [string, string]): ChainRun => ({ a, b, chain: [a], misses: 0, over: false, won: false });
export const linksOf = (r: ChainRun) => r.chain.length - 1;

/** Adds a person to the end. A miss leaves the chain alone; someone who links to the target finishes it. */
export function addLink(g: ChainGraph, r: ChainRun, id: string, max = MAX_LINKS): { run: ChainRun; result: "added" | "won" | "miss" | "repeat" | "full" } {
  if (r.over || r.chain.includes(id)) return { run: r, result: "repeat" };
  if (!linked(g, r.chain.at(-1)!, id)) return { run: { ...r, misses: r.misses + 1 }, result: "miss" };
  const chain = [...r.chain, id];
  if (id === r.b) return { run: { ...r, chain, over: true, won: true }, result: "won" };
  if (linked(g, id, r.b)) return { run: { ...r, chain: [...chain, r.b], over: true, won: true }, result: "won" };
  if (chain.length > max - 1) return { run: r, result: "full" };
  return { run: { ...r, chain }, result: "added" };
}
export const undoLink = (r: ChainRun): ChainRun => (r.over || r.chain.length < 2 ? r : { ...r, chain: r.chain.slice(0, -1) });
export const giveUp = (r: ChainRun): ChainRun => (r.over ? r : { ...r, over: true });

/** Whether a chain really joins the two: both ends right, nobody twice, every link on record, no longer than `max`. */
export function realChain(g: ChainGraph, [a, b]: [string, string], chain: unknown, max = MAX_LINKS): chain is string[] {
  if (!Array.isArray(chain) || chain.length < 2 || chain.length > max + 1 || !chain.every((x) => typeof x === "string")) return false;
  if (chain[0] !== a || chain.at(-1) !== b || new Set(chain).size !== chain.length) return false;
  return chain.every((id, i) => i === 0 || linked(g, chain[i - 1], id));
}

/** 0 to 1: a shortest chain is 1, twice as long is a half. Null when the chain is not a real one between the two. */
export function scoreChain(g: ChainGraph, [a, b]: [string, string], chain: unknown): number | null {
  if (!realChain(g, [a, b], chain)) return null;
  return (shortestChain(g, a, b)!.length - 1) / (chain.length - 1);
}

export const chainDay = (now = Date.now()) => Math.max(1, Math.floor((now - CHAIN_START) / 86_400_000) + 1);
/** The day's pair: the same for everyone, walking the topic's own list so none comes back until all have been played. */
export const dailyPair = (f: ChainFile, day: number): [string, string] => f.daily[(day - 1) % f.daily.length]!;
