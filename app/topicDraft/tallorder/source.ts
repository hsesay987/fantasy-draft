// Where Tall Order gets its questions. The engine is on every phone in the room and a Guesser must not be able to find the
// answers there, so only the server loads the deck, by importing cards.ts, which registers it here.
import type { TallCard } from "./types";

let deck: TallCard[] | null = null;
export function setTallDeck(cards: TallCard[]): void {
  deck = cards;
}
/** Throws if the deck wasn't loaded, so a missing import can't pass as a game with no questions. */
export function tallDeck(): TallCard[] {
  if (!deck) throw new Error("Tall Order questions not loaded: import tallorder/cards where the game is dealt");
  return deck;
}
