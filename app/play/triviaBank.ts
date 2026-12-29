// Loads the bundled question bank when a game needs it, so no page downloads it up front.
import { useEffect, useState } from "react";
import type { GameSetup } from "./types";

export const loadTriviaBank = () => import("../topicDraft/trivia");

/** A solo quiz with no questions from the server deals from the bundled bank, so it can't start before the bank is here. */
export const needsTriviaBank = (setup: GameSetup) => (setup.format === "feud" && !setup.quiz?.surveys?.length) || (setup.format === "jeopardy" && !setup.quiz?.categories?.length);

/** Every survey answer for a topic, to suggest while typing: it never gives away what is on this board. Empty until the bank loads. */
export function useSurveyVocab(pool: string): string[] {
  const [vocab, setVocab] = useState<{ pool: string; words: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    loadTriviaBank().then((bank) => { if (live) setVocab({ pool, words: [...new Set(bank.surveysFor(pool).flatMap((x) => [...x.answers, ...x.decoys]))].sort() }); }, () => { /* offline: play on without suggestions */ });
    return () => { live = false; };
  }, [pool]);
  return vocab?.pool === pool ? vocab.words : NONE;
}
const NONE: string[] = [];
