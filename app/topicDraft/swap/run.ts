// One Letter Swap run and what can be told about it without the word lists, so the Daily tab can read a saved one.
export const MAX_STEPS = 20;
/** ladder[0] is the start word; each word after it is a step. */
export type SwapRun = { start: string; target: string; ladder: string[]; over: boolean; won: boolean };

export const stepsOf = (r: SwapRun) => r.ladder.length - 1;
/** The two words differ in exactly one place. */
export const oneApart = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
/** Shaped like a ladder: four-letter words, each one letter from the last, none twice, within the step limit. */
export const isLadder = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.length <= MAX_STEPS + 1 && v.every((w, i) => typeof w === "string" && /^[a-z]{4}$/.test(w) && (i === 0 || oneApart(v[i - 1], w))) && new Set(v).size === v.length;
