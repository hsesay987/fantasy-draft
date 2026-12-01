import { describe, expect, it } from "vitest";
import { buildOpenTdbCategories, toClue, type RawQ } from "./opentdb";

const q = (difficulty: string, n: number, over: Partial<RawQ> = {}): RawQ => ({
  difficulty,
  question: `Which answer is the right one for question ${difficulty} ${n}?`,
  correct_answer: `Right ${n}`,
  incorrect_answers: [`Wrong A${n}`, `Wrong B${n}`, `Wrong C${n}`],
  ...over,
});

describe("toClue", () => {
  it("keeps a normal question", () => {
    expect(toClue(q("easy", 1))).toEqual({ q: q("easy", 1).question, right: "Right 1", wrong: ["Wrong A1", "Wrong B1", "Wrong C1"] });
  });
  it("drops long answers, repeated options, giveaways and dated wording", () => {
    expect(toClue(q("easy", 1, { correct_answer: "x".repeat(46) }))).toBeNull();
    expect(toClue(q("easy", 1, { incorrect_answers: ["Right 1", "B", "C"] }))).toBeNull();
    expect(toClue(q("easy", 1, { question: "Which planet is Mars, the red planet next to Earth?", correct_answer: "Mars" }))).toBeNull();
    expect(toClue(q("easy", 1, { question: "Who is currently the coach of the national team?" }))).toBeNull();
    expect(toClue(q("easy", 1, { incorrect_answers: ["All of the above", "B", "C"] }))).toBeNull();
  });
});

describe("buildOpenTdbCategories", () => {
  it("deals columns of four, easiest first, with unique names", () => {
    const raw = [...[1, 2, 3, 4].map((n) => q("easy", n)), ...[1, 2, 3].map((n) => q("medium", n + 10)), ...[1, 2].map((n) => q("hard", n + 20))];
    const cats = buildOpenTdbCategories(raw, "Anime");
    expect(cats.map((c) => c.name)).toEqual(["Anime Mix 1", "Anime Mix 2"]);
    for (const c of cats) {
      expect(c.clues).toHaveLength(4);
      expect(c.clues[0]!.right).toMatch(/^Right [1-4]$/); // first clue is always an easy one
      expect(c.clues[3]!.right).toMatch(/^Right (1[1-3]|2[12])$/); // last clue is hard (or medium when hard runs out)
    }
  });
  it("skips duplicate questions", () => {
    expect(buildOpenTdbCategories([q("easy", 1), q("easy", 1), q("medium", 2), q("hard", 3)], "X")).toEqual([]);
  });
});
