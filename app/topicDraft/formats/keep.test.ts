import { describe, expect, it } from "vitest";
import { decide, init, slotsLeft, turnPlayer } from "./keep";
import type { Item } from "../types";

const pool = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, name: `Item ${i}`, stats: { power: i }, tags: [] })) as unknown as Item[];

describe("Keep or Delete", () => {
  it("skips a player whose roster is full instead of making them pass", () => {
    let s = init({ players: ["Ann", "Bob"], pool, teamSize: 2, weights: { power: 1 }, seed: 3 });
    // Ann keeps twice (filling her roster); Bob deletes.
    s = decide(s, true); // Ann keeps
    s = decide(s, false); // Bob deletes
    s = decide(s, true); // Ann keeps: roster full
    expect(slotsLeft(s, "Ann")).toBe(0);
    s = decide(s, false); // Bob deletes; Ann's next turn is skipped
    expect(turnPlayer(s)).toBe("Bob");
    while (!s.done) {
      expect(turnPlayer(s)).toBe("Bob");
      s = decide(s, true);
    }
    expect(s.keeps.Ann).toHaveLength(2);
    expect(s.keeps.Bob).toHaveLength(2);
  });
  it("ends the game once every roster is full", () => {
    let s = init({ players: ["Ann", "Bob"], pool, teamSize: 1, weights: { power: 1 }, seed: 1 });
    s = decide(s, true);
    s = decide(s, true);
    expect(s.done).toBe(true);
  });
});
