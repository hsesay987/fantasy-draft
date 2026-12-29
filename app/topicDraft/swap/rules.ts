// Letter Swap: change one letter at a time from the start word to the target. Pure rules, shared by the page and the API.
// This file loads the word lists, so only /letterswap and the API import it.
import { isLadder, MAX_STEPS, oneApart, stepsOf, type SwapRun } from "./run";
import { ACCEPTED, DAILY, ENDS, PUZZLE } from "./words";

export { MAX_STEPS, oneApart, stepsOf, type SwapRun } from "./run";
export type StepResult = "added" | "won" | "same" | "notone" | "notword" | "repeat" | "full" | "over";
export type SwapPair = [string, string];

const accepted = new Set(ACCEPTED.split(" ")), puzzle = new Set(PUZZLE.split(" "));
export const isWord = (w: string) => accepted.has(w);
export const isPuzzleWord = (w: string) => puzzle.has(w);

export const startSwap = ([start, target]: SwapPair): SwapRun => ({ start, target, ladder: [start], over: false, won: false });

export function tryWord(r: SwapRun, word: string): { run: SwapRun; result: StepResult } {
  const last = r.ladder.at(-1)!;
  const no = (result: StepResult) => ({ run: r, result });
  if (r.over) return no("over");
  if (word === last) return no("same");
  if (!oneApart(last, word)) return no("notone");
  if (!isWord(word)) return no("notword");
  if (r.ladder.includes(word)) return no("repeat");
  if (stepsOf(r) >= MAX_STEPS) return no("full");
  const won = word === r.target;
  return { run: { ...r, ladder: [...r.ladder, word], over: won, won }, result: won ? "won" : "added" };
}
/** Return to an earlier word; the ones after it go. */
export const backTo = (r: SwapRun, i: number): SwapRun => (r.over || i < 0 || i >= stepsOf(r) ? r : { ...r, ladder: r.ladder.slice(0, i + 1) });
export const takeBack = (r: SwapRun) => backTo(r, stepsOf(r) - 1);
export const giveUp = (r: SwapRun): SwapRun => (r.over ? r : { ...r, over: true });

type Graph = Map<string, string[]>;
const AZ = "abcdefghijklmnopqrstuvwxyz";
function graphOf(words: Set<string>): Graph {
  const near = (w: string) => [0, 1, 2, 3].flatMap((i) => [...AZ].map((c) => w.slice(0, i) + c + w.slice(i + 1))).filter((v) => v !== w && words.has(v)).sort();
  return new Map([...words].map((w) => [w, near(w)]));
}
const graphs: { all?: Graph; everyday?: Graph } = {};
const allWords = () => (graphs.all ??= graphOf(accepted));
const everyday = () => (graphs.everyday ??= graphOf(puzzle));

/** Each word reached from `from`, with the word it was reached through: breadth first, so by a shortest way. */
function walk(g: Graph, from: string, to?: string): Map<string, string | null> {
  const via = new Map<string, string | null>([[from, null]]), queue = [from];
  for (const u of queue) {
    if (u === to) break;
    for (const v of g.get(u) ?? []) if (!via.has(v)) { via.set(v, u); queue.push(v); }
  }
  return via;
}
function pathIn(via: Map<string, string | null>, to: string): string[] | null {
  if (!via.has(to)) return null;
  const path: string[] = [];
  for (let w: string | null | undefined = to; w; w = via.get(w)) path.unshift(w);
  return path;
}
/** A shortest ladder through everyday words, always the same one for a pair. */
export const bestLadder = (a: string, b: string) => pathIn(walk(everyday(), a, b), b);

/** Best of 4 to 6 on everyday words, no shorter by knowing rare ones, and neither end a dead end. */
export function fairPair(a: string, b: string): boolean {
  const steps = (bestLadder(a, b)?.length ?? 0) - 1;
  if (steps < 4 || steps > 6) return false;
  if ([a, b].some((w) => everyday().get(w)!.length < 2)) return false;
  return pathIn(walk(allWords(), a, b), b)!.length - 1 === steps;
}

export const dailySwap = (day: number): SwapPair => DAILY[(day - 1) % DAILY.length]!;

/** A random fair pair, never the one just played. */
export function practiceSwap(rand: () => number, not?: SwapPair): SwapPair {
  const ends = ENDS.split(" ");
  const pick = () => ends[Math.floor(rand() * ends.length)]!;
  for (let tries = 0; tries < 500; tries++) {
    const a = pick(), b = pick();
    if (!(not && not[0] === a && not[1] === b) && fairPair(a, b)) return [a, b];
  }
  return DAILY.find((p) => p[0] !== not?.[0])!;
}

/** Could this ladder have been played for this pair? */
export const realLadder = ([a, b]: SwapPair, ladder: unknown): ladder is string[] =>
  isLadder(ladder) && ladder[0] === a && ladder.at(-1) === b && ladder.every(isWord);
/** Best steps over the ladder's steps (1 is perfect), or null when the ladder doesn't solve the pair. */
export function scoreLadder(pair: SwapPair, ladder: unknown): number | null {
  return realLadder(pair, ladder) ? (bestLadder(...pair)!.length - 1) / (ladder.length - 1) : null;
}
