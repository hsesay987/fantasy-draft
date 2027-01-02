// Where Stat Bluff gets its facts. The engine is on every phone in the room and nobody must be able to find the truth
// there, so only the server loads the deck, by importing cards.ts, which registers it here.
import type { BluffCard } from "./types";

type Decks = { written: BluffCard[]; sports: () => BluffCard[] };
let decks: Decks | null = null;
export function setBluffDecks(d: Decks): void {
  decks = d;
}
/** Throws if the facts weren't loaded, so a missing import can't pass as a game with no facts. */
export function bluffDecks(): Decks {
  if (!decks) throw new Error("Stat Bluff facts not loaded: import bluff/cards where the game is dealt");
  return decks;
}
