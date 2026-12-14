import { describe, expect, it } from "vitest";
import { checkQuestions, questionLines } from "./questionCheck";
import type { LLM } from "./judge.service";

const reply = (text: string): LLM => ({ complete: async () => text });
const summit = { categories: [{ name: "Space", clues: [
  { q: "Closest planet to the Sun?", right: "Venus", wrong: ["Mercury", "Mars", "Earth"] },
  { q: "Largest planet?", right: "Jupiter", wrong: ["Saturn", "Mars", "Venus"] },
] }] };

describe("questionLines", () => {
  it("numbers each trivia clue with its right and wrong answers", () => {
    expect(questionLines("summit", summit)).toEqual([
      "1. [Space] Closest planet to the Sun? Right: Venus. Wrong: Mercury; Mars; Earth",
      "2. [Space] Largest planet? Right: Jupiter. Wrong: Saturn; Mars; Venus",
    ]);
  });
  it("covers surveys, NPAT questions and Dodge categories", () => {
    expect(questionLines("hotair", { surveys: [{ q: "A pizza topping", answers: ["Cheese", "Pepperoni"] }] })).toEqual(["1. A pizza topping Answers, most popular first: Cheese; Pepperoni"]);
    expect(questionLines("npat", { questions: ["Something in a junk drawer"] })).toEqual(["1. Something in a junk drawer"]);
    expect(questionLines("dodge", { categories: ["Fruits"] })).toEqual(["1. Fruits"]);
  });
  it("skips games that are not questions", () => {
    expect(questionLines("draft", { items: [] })).toEqual([]);
    expect(questionLines("vote", { cards: [] })).toEqual([]);
  });
});

describe("checkQuestions", () => {
  it("keeps the model's valid flags", async () => {
    const llm = reply('{"flags":[{"n":1,"problem":"wrong","note":"Mercury is closest; Venus is listed as right."}]}');
    expect(await checkQuestions(llm, "summit", summit)).toEqual([{ n: 1, problem: "wrong", note: "Mercury is closest; Venus is listed as right." }]);
  });
  it("drops flags for questions that don't exist or problems it doesn't know", async () => {
    const llm = reply('{"flags":[{"n":9,"problem":"wrong","note":"x"},{"n":2,"problem":"boring","note":"x"},{"n":"2","problem":"unclear","note":"Which planet? Fine."}]}');
    expect(await checkQuestions(llm, "summit", summit)).toEqual([{ n: 2, problem: "unclear", note: "Which planet? Fine." }]);
  });
  it("returns an empty list when nothing is wrong", async () => {
    expect(await checkQuestions(reply('{"flags":[]}'), "summit", summit)).toEqual([]);
  });
  it("returns null when the model fails or answers nonsense, so the game is never blocked", async () => {
    expect(await checkQuestions({ complete: async () => { throw new Error("down"); } }, "summit", summit)).toBeNull();
    expect(await checkQuestions(reply("sorry"), "summit", summit)).toBeNull();
    expect(await checkQuestions(null, "summit", summit)).toBeNull();
  });
  it("does not call the model for games with no questions", async () => {
    let called = false;
    expect(await checkQuestions({ complete: async () => { called = true; return "{}"; } }, "draft", { items: [] })).toEqual([]);
    expect(called).toBe(false);
  });
  it("clips long notes", async () => {
    const [f] = (await checkQuestions(reply(`{"flags":[{"n":1,"problem":"wrong","note":"${"a".repeat(400)}"}]}`), "summit", summit))!;
    expect(f!.note.length).toBeLessThanOrEqual(160);
  });
});
