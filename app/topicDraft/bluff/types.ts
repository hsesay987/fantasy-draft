export type BluffCard = {
  id: string;
  /** The fact, with "___" where the answer goes. */
  text: string;
  answer: string;
  /** Other ways of writing the truth: a lie matching one of these is refused too. */
  alts?: string[];
  /** A number card: lies must be numbers. */
  num?: boolean;
  /** Number cards: a lie this close to the truth is refused. Unset means 5% of the truth; 0 means only the exact number. */
  close?: number;
  /** The page the fact was checked against. Written cards only: sports cards come from our own NBA numbers. */
  src?: string;
};

export const BLUFF_POOL = "classic";
