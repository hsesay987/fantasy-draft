import { describe, expect, it } from "vitest";
import { columnsFor, fromRows, toRows, fromSections, toSections } from "./rows";
import { EXAMPLES, blankFields, toInput } from "./lines";
import { checkCustom } from "../topicDraft/custom";

describe("row editor", () => {
  it("names each kind's columns, with the topic's or author's stats", () => {
    expect(columnsFor("vote", blankFields("vote")).map((c) => c.label)).toEqual(["Prompt", "Side A", "Side B"]);
    expect(columnsFor("draft", { ...blankFields("draft"), stats: "Flavour, Crunch" }).map((c) => [c.label, c.type])).toEqual([["Name", "text"], ["Group", "text"], ["Flavour", "number"], ["Crunch", "number"]]);
    expect(columnsFor("criteria", { ...blankFields("criteria"), topic: "superheroes" }).map((c) => c.type)).toEqual(["text", "text", "weight", "weight", "weight", "weight", "weight"]);
    expect(columnsFor("sayless", blankFields("sayless"))[1]!.type).toBe("par");
  });

  it("lines out of and back into rows, lining up a missing optional part", () => {
    const cols = columnsFor("criteria", { ...blankFields("criteria"), topic: "superheroes" });
    const rows = toRows("Heist | In and out. | 0 | 3 | 2 | 0 | 1\nBrawl | 3 | 0 | 0 | 1 | 3", cols);
    expect(rows).toEqual([["Heist", "In and out.", "0", "3", "2", "0", "1"], ["Brawl", "", "3", "0", "0", "1", "3"]]);
    expect(fromRows(rows, cols)).toBe("Heist | In and out. | 0 | 3 | 2 | 0 | 1\nBrawl | 3 | 0 | 0 | 1 | 3");
    const draft = columnsFor("draft", { ...blankFields("draft"), stats: "A, B" });
    expect(fromRows([["Nap", "", "", "", "", "", "3"]], cols)).toBe("Nap | 0 | 0 | 0 | 0 | 3");
    expect(toRows("Ham | 70 | 20", draft)).toEqual([["Ham", "", "70", "20"]]);
    expect(fromRows([["Ham", "", "70", "20"], ["", "", "", ""]], draft)).toBe("Ham | 70 | 20");
    // Answers 4 and 5 of a survey are optional: blank ones are left off the end.
    const hot = columnsFor("hotair", blankFields("hotair"));
    expect(fromRows([["Name a pet", "Dog", "Cat", "Fish", "", ""]], hot)).toBe("Name a pet | Dog | Cat | Fish");
  });

  it("every example survives the row editor unchanged", () => {
    for (const [kind, f] of Object.entries(EXAMPLES)) {
      if (kind === "summit") continue;
      const cols = columnsFor(kind as never, f);
      const body = fromRows(toRows(f.body, cols), cols);
      expect(checkCustom(toInput(kind as never, { ...f, body })), kind).toEqual(checkCustom(toInput(kind as never, f)));
      if (f.lenses) {
        const lc = columnsFor("lenses", f);
        expect(fromRows(toRows(f.lenses, lc), lc)).toBe(f.lenses);
      }
    }
  });

  it("a Summit board as categories of four clues", () => {
    const f = EXAMPLES.summit;
    const sections = toSections(f.body);
    expect(sections).toHaveLength(4);
    expect(sections[0]!.name).toBe("Space");
    expect(sections[0]!.rows[0]).toEqual(["Closest planet to the Sun?", "Mercury", "Venus", "Mars", "Earth"]);
    expect(checkCustom(toInput("summit", { ...f, body: fromSections(sections) }))).toEqual(checkCustom(toInput("summit", f)));
    expect(toSections("")).toEqual([]);
  });
});
