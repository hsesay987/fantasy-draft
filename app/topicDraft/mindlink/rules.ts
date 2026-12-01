// Mind Link's timing, grouping and vote rules. Pure, shared by the engine, the server and the room screens.
import { close, matchKey, sameThing } from "../dodge/rules";
import { shuffle } from "../rng";

export { JUDGE_MS } from "../dodge/rules";

/** Typed start words: every player has this long to type one. */
export const START_MS = 20_000;
export const ANSWER_MS = 30_000;
export const VOTE_MS = 15_000;
export const REVEAL_MS = 10_000;
export const MAX_ROUNDS = 8;
/** Close calls sent to the judge each round, at most. */
export const JUDGE_PAIRS = 10;
/** Words in play the host can pick. */
export const WORD_COUNTS = [2, 3, 4, 5] as const;
export const ANSWER_MAX = 40;

/** Players who typed the same word. `lead` is the spelling most of them used (tie: the first typed). */
export type Group = { lead: string; spellings: string[]; members: string[] };

/** The answer repeats a word already in the chain: same key, or the same thing said more specifically. */
export function isEcho(answer: string, used: string[]): boolean {
  const key = matchKey(answer);
  if (!key) return false;
  return used.some((u) => {
    const k = matchKey(u);
    return !!k && (k === key || sameThing(answer, u));
  });
}

/** Groups ranked biggest first; on a size tie, the one earlier in the list stays ahead. */
function ranked(groups: Group[]): number[] {
  return groups.map((_, i) => i).sort((a, b) => groups[b]!.members.length - groups[a]!.members.length || a - b);
}

/**
 * Joins groups that `joins(root, other)` says belong together. Each group, in `order` (biggest first by default),
 * joins the first root it matches, else becomes a root itself. A root keeps its lead, and a group that joined is never
 * matched against again, so matches never chain. The result is biggest first, then in the groups' original order.
 */
function fold(groups: Group[], joins: (root: number, other: number) => boolean, order = ranked(groups)): Group[] {
  const roots: number[] = [];
  const merged = new Map<number, Group>();
  for (const i of order) {
    const root = roots.find((r) => joins(r, i));
    if (root === undefined) {
      roots.push(i);
      merged.set(i, { ...groups[i]!, spellings: [...groups[i]!.spellings], members: [...groups[i]!.members] });
      continue;
    }
    const into = merged.get(root)!;
    for (const s of groups[i]!.spellings) if (!into.spellings.includes(s)) into.spellings.push(s);
    into.members.push(...groups[i]!.members);
  }
  return roots.sort((a, b) => merged.get(b)!.members.length - merged.get(a)!.members.length || a - b).map((r) => merged.get(r)!);
}

/**
 * Sorts a round's answers into groups. Blanks and echoes come out first. Exact `matchKey` matches group next, then a
 * group joins a bigger one when its lead is `sameThing` as that group's lead. `order` is the player order, used for
 * "first typed".
 */
export function groupAnswers(answers: Record<string, string>, order: string[], used: string[]): { groups: Group[]; echo: string[]; blank: string[] } {
  const players = [...order.filter((p) => Object.hasOwn(answers, p)), ...Object.keys(answers).filter((p) => !order.includes(p))];
  const echo: string[] = [], blank: string[] = [];
  const byKey = new Map<string, { counts: Map<string, number>; members: string[] }>();
  for (const p of players) {
    const text = String(answers[p] ?? "").trim();
    const key = matchKey(text);
    if (!key) { blank.push(p); continue; }
    if (isEcho(text, used)) { echo.push(p); continue; }
    const k = byKey.get(key) ?? { counts: new Map<string, number>(), members: [] };
    k.counts.set(text, (k.counts.get(text) ?? 0) + 1);
    k.members.push(p);
    byKey.set(key, k);
  }
  const exact: Group[] = [...byKey.values()].map(({ counts, members }) => {
    const spellings = [...counts.keys()];
    const lead = spellings.reduce((best, s) => (counts.get(s)! > counts.get(best)! ? s : best));
    return { lead, spellings, members };
  });
  // On a size tie the shorter (more general) lead is the root, so "Coke" leads "Diet Coke" whoever typed first.
  const rootFirst = exact.map((_, i) => i).sort((a, b) => exact[b]!.members.length - exact[a]!.members.length
    || matchKey(exact[a]!.lead).length - matchKey(exact[b]!.lead).length || a - b);
  const groups = fold(exact, (r, i) => sameThing(exact[r]!.lead, exact[i]!.lead), rootFirst);
  return { groups, echo, blank };
}

/** Close calls for the judge: pairs of group indexes whose leads are `close`, biggest groups first, at most JUDGE_PAIRS. */
export function judgePairs(groups: Group[]): [number, number][] {
  const rank = ranked(groups);
  const pairs: [number, number][] = [];
  for (let a = 0; a < rank.length; a++) {
    for (let b = a + 1; b < rank.length; b++) {
      if (pairs.length >= JUDGE_PAIRS) return pairs;
      const i = rank[a]!, j = rank[b]!;
      if (close(groups[i]!.lead, groups[j]!.lead)) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** Applies the judge's "same" verdicts by group index. The bigger group's lead stays (tie: the lower index). */
export function mergeGroups(groups: Group[], same: [number, number][]): Group[] {
  const key = (a: number, b: number) => `${Math.min(a, b)}:${Math.max(a, b)}`;
  const pairs = new Set(same.map(([a, b]) => key(a, b)));
  return fold(groups, (r, i) => pairs.has(key(r, i)));
}

/**
 * The top n candidates by votes. Each voter counts for up to n distinct candidates; anything else is ignored. Ties go
 * to the word more players typed, then to a draw from `seed`.
 */
export function tally(candidates: string[], votes: Record<string, string[]>, typers: Record<string, number>, n: number, seed: number): string[] {
  const unique = [...new Set(candidates)];
  const count = new Map(unique.map((c) => [c, 0]));
  for (const picks of Object.values(votes)) {
    const valid = [...new Set(picks)].filter((c) => count.has(c)).slice(0, n);
    for (const c of valid) count.set(c, count.get(c)! + 1);
  }
  const [drawn] = shuffle(unique, seed);
  const draw = new Map(drawn.map((c, i) => [c, i]));
  return [...unique]
    .sort((a, b) => count.get(b)! - count.get(a)! || (typers[b] ?? 0) - (typers[a] ?? 0) || draw.get(a)! - draw.get(b)!)
    .slice(0, Math.max(0, n));
}

/** The team links up: at least two playing players, all in one group, none blank or echoed. */
export function linked(groups: Group[], echo: string[], blank: string[], playing: string[]): boolean {
  if (playing.length < 2) return false;
  if (playing.some((p) => echo.includes(p) || blank.includes(p))) return false;
  return groups.some((g) => playing.every((p) => g.members.includes(p)));
}
