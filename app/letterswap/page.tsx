import type { Metadata } from "next";
import { LetterSwapGame } from "./LetterSwapGame";

export const metadata: Metadata = {
  title: "Letter Swap",
  description: "Change one letter at a time to turn one word into another. A free word ladder every day, scored against the best possible.",
  alternates: { canonical: "/letterswap" },
};

export default function LetterSwapPage() {
  return <LetterSwapGame />;
}
