import { describe, expect, it } from "vitest";
import { previewLines } from "./preview";

describe("a community game's public preview", () => {
  it("shows a Summit board's categories and clues, never its answers", () => {
    const content = { categories: [{ name: "Space", clues: [{ q: "Closest star?", right: "The Sun", wrong: ["Sirius", "Vega", "Rigel"] }] }] };
    const lines = previewLines("summit", content);
    expect(lines).toEqual(["# Space", "Closest star?"]);
    expect(lines.join()).not.toMatch(/Sun|Sirius/);
  });

  it("shows Hot Air questions with how many answers, not the answers", () => {
    const lines = previewLines("hotair", { surveys: [{ q: "Name a fruit", answers: ["Apple", "Banana", "Cherry"] }] });
    expect(lines).toEqual(["Name a fruit · 3 answers"]);
  });

  it("shows other kinds as written", () => {
    expect(previewLines("dodge", { categories: ["Kitchen things", "Pets"] })).toEqual(["Kitchen things", "Pets"]);
  });
});
