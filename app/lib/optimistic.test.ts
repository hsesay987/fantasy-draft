import { describe, expect, it } from "vitest";
import { thumbsAfter } from "./optimistic";

describe("thumbsAfter", () => {
  const t = (up: number, down: number, mine: 1 | -1 | 0) => ({ up, down, mine });

  it("adds a first thumb", () => {
    expect(thumbsAfter(t(3, 1, 0), 1, false)).toEqual(t(4, 1, 1));
    expect(thumbsAfter(t(3, 1, 0), -1, false)).toEqual(t(3, 2, -1));
  });

  it("moves a thumb from one side to the other", () => {
    expect(thumbsAfter(t(3, 1, 1), -1, false)).toEqual(t(2, 2, -1));
    expect(thumbsAfter(t(3, 1, -1), 1, true)).toEqual(t(4, 0, 1));
  });

  it("clears the same thumb only where a repeat clicks it off", () => {
    expect(thumbsAfter(t(3, 1, 1), 1, true)).toEqual(t(2, 1, 0));
    expect(thumbsAfter(t(3, 1, 1), 1, false)).toEqual(t(3, 1, 1));
  });

  it("never counts below zero", () => {
    expect(thumbsAfter(t(0, 0, 1), -1, false)).toEqual(t(0, 1, -1));
  });
});
