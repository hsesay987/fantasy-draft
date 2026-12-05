import { describe, expect, it } from "vitest";
import { checkCustom } from "../topicDraft/custom";
import { EXAMPLES, blankFields, fromContent, toInput } from "./lines";

describe("editor lines", () => {
  it("every kind's example is a valid game", () => {
    for (const [kind, f] of Object.entries(EXAMPLES)) {
      const r = checkCustom(toInput(kind as never, f));
      expect(r.ok ? [] : r.errors, kind).toEqual([]);
    }
  });

  it("round-trips content back into the same lines", () => {
    for (const [kind, f] of Object.entries(EXAMPLES)) {
      const r = checkCustom(toInput(kind as never, f));
      if (!r.ok) throw new Error(kind);
      const back = fromContent(r.data);
      expect(checkCustom(toInput(kind as never, back))).toEqual(r);
    }
  });

  it("reads the line formats", () => {
    expect(toInput("vote", { ...blankFields("vote"), title: "T", body: "Is it?  |  Yes | No\n\n  " }).content).toEqual({ ask: "", cards: [{ prompt: "Is it?", a: "Yes", b: "No" }] });
    expect(toInput("sayless", { ...blankFields("sayless"), body: "Moon\nBlack hole | 4" }).content).toEqual({ words: [{ name: "Moon", par: 3 }, { name: "Black hole", par: 4 }] });
    expect(toInput("insync", { ...blankFields("insync"), body: "Cold | Hot" }).content).toEqual({ pairs: [{ left: "Cold", right: "Hot" }] });
    expect(toInput("dodge", { ...blankFields("dodge"), body: "Fruits\nColors" }).content).toEqual({ categories: ["Fruits", "Colors"] });
    expect(toInput("criteria", { ...blankFields("criteria"), topic: "superheroes", body: "Heist | In and out. | 0 | 3 | 2\nBrawl | 3 | 0 | 0 | 1 | 3" }).content).toEqual({
      topic: "superheroes",
      missions: [{ title: "Heist", blurb: "In and out.", weights: [0, 3, 2] }, { title: "Brawl", weights: [3, 0, 0, 1, 3] }],
    });
    expect(toInput("npat", { ...blankFields("npat"), body: "Something sticky\n\nA hobby" }).content).toEqual({ questions: ["Something sticky", "A hobby"] });
    const draft = toInput("draft", { ...blankFields("draft"), stats: "Flavour, Crunch", body: "Bacon | Meat | 90 | 70\nOlive | 40 | 20", lenses: "Date night | 3 | 1" }).content as { items: unknown[]; lenses: unknown[] };
    expect(draft.items).toEqual([{ name: "Bacon", group: "Meat", values: [90, 70] }, { name: "Olive", values: [40, 20] }]);
    expect(draft.lenses).toEqual([{ title: "Date night", weights: [3, 1] }]);
    const summit = toInput("summit", { ...blankFields("summit"), body: "# Space\nBiggest planet? | Jupiter | Mars | Venus | Earth" }).content as { categories: { name: string; clues: unknown[] }[] };
    expect(summit.categories[0]).toEqual({ name: "Space", clues: [{ q: "Biggest planet?", right: "Jupiter", wrong: ["Mars", "Venus", "Earth"] }] });
  });
});
