import type { StepResult } from "../topicDraft/swap/rules";

/** The word with one letter swapped, or the same word when no tile is picked. */
export const replaceAt = (word: string, i: number | null, letter: string) => (i === null ? word : word.slice(0, i) + letter + word.slice(i + 1));

const NOTES: Partial<Record<StepResult, string>> = {
  notword: "Not in our word list",
  repeat: "Already in your ladder",
  notone: "Change just one letter",
  full: "Your ladder is full. Go back or give up",
};
/** Why a step was refused; null when there is nothing to explain. */
export const stepNote = (result: StepResult): string | null => NOTES[result] ?? null;

/** A green square for each step up to the best, yellow for each one past it. */
export const squares = (steps: number, best: number) => "🟩".repeat(Math.min(steps, best)) + "🟨".repeat(Math.max(0, steps - best));
