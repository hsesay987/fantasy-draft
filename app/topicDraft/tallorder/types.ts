/** One Tall Order question: exactly ten words. */
export type TallCard = {
  id: string;
  q: string;
  /** What counts as right; the first is the one shown. */
  answers: string[];
  /** Real things a near miss could mean instead ("Austria" when the answer is Australia). */
  not?: string[];
  /** The page the fact was checked against. */
  src: string;
};
