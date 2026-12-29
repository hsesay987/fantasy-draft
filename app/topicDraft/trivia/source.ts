// Where the engine gets its bundled questions. The engine is in every room and game screen, and the bank is big, so the
// places that deal questions load it by importing the bank (index.ts), which registers itself here.
import type { Survey, TriviaCategory } from "./types";

type TriviaSource = { bundledCategories: (pool: string) => TriviaCategory[]; surveysFor: (pool: string) => Survey[] };
let source: TriviaSource | null = null;
export function setTriviaSource(s: TriviaSource): void {
  source = s;
}
/** Throws if the bank wasn't loaded, so a missing import can't pass as a topic with no questions. */
function bank(): TriviaSource {
  if (!source) throw new Error("Trivia bank not loaded: import topicDraft/trivia where questions are dealt");
  return source;
}
export const bundledCategories = (pool: string) => bank().bundledCategories(pool);
export const surveysFor = (pool: string) => bank().surveysFor(pool);
