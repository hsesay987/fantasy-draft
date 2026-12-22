import { describe, expect, it } from "vitest";
import { PUNCH_CARDS } from "./cards";

describe("Punch Line cards", () => {
  it("has plenty of each kind, unique ids and texts, nothing too long", () => {
    expect(PUNCH_CARDS.filter((c) => c.kind === "answer").length).toBeGreaterThanOrEqual(100);
    expect(PUNCH_CARDS.filter((c) => c.kind === "who").length).toBeGreaterThanOrEqual(40);
    expect(new Set(PUNCH_CARDS.map((c) => c.id)).size).toBe(PUNCH_CARDS.length);
    expect(new Set(PUNCH_CARDS.map((c) => c.text.toLowerCase())).size).toBe(PUNCH_CARDS.length);
    for (const c of PUNCH_CARDS) {
      expect(c.id).toMatch(/^pl:[aw]\d{3}$/);
      expect(c.text.length).toBeLessThanOrEqual(90);
      if (c.kind === "who") expect(c.text).toMatch(/^Who here .+\?$/);
    }
  });
});
