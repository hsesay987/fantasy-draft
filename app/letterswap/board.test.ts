import { describe, expect, it } from "vitest";
import { replaceAt, squares, stepNote } from "./board";

describe("Letter Swap board", () => {
  it("swaps one letter, and changes nothing without a tile picked", () => {
    expect(replaceAt("cold", 2, "r")).toBe("cord");
    expect(replaceAt("cold", 0, "c")).toBe("cold");
    expect(replaceAt("cold", null, "r")).toBe("cold");
  });

  it("says why a step was refused, and nothing for a letter that was already there", () => {
    expect(stepNote("notword")).toBe("Not in our word list");
    expect(stepNote("repeat")).toBe("Already in your ladder");
    expect(stepNote("full")).toBe("Your ladder is full. Go back or give up");
    for (const r of ["same", "added", "won", "over"] as const) expect(stepNote(r)).toBeNull();
  });

  it("draws a square a step, yellow past the best", () => {
    expect(squares(4, 4)).toBe("🟩🟩🟩🟩");
    expect(squares(6, 4)).toBe("🟩🟩🟩🟩🟨🟨");
  });
});
