import { describe, expect, it } from "vitest";
import { MAX_GUESSES, type Hint } from "./engine";
import type { Column } from "./data";
import { SCENE, flagLevel, isOver, report, spot, type Shot } from "./strike";

const miss = (closeness: number): Shot => ({ closeness, correct: false });
const onRadar = (s: ReturnType<typeof spot>) => Math.hypot(s.bx - SCENE.radarX, s.by - SCENE.radarY);

describe("where a strike lands", () => {
  it("puts a correct guess on the target, on the field and on the radar", () => {
    expect(spot({ closeness: 100, correct: true }, 3)).toEqual({ x: SCENE.target, bx: SCENE.radarX, by: SCENE.radarY });
  });
  it("lands closer guesses nearer the target in both places", () => {
    for (let n = 0; n < MAX_GUESSES; n++) {
      const far = spot(miss(10), n), near = spot(miss(90), n);
      expect(Math.abs(near.x - SCENE.target)).toBeLessThan(Math.abs(far.x - SCENE.target));
      expect(onRadar(near)).toBeLessThan(onRadar(far));
    }
  });
  it("keeps the field and the radar on the same side, and everything in the picture", () => {
    for (let n = 0; n < MAX_GUESSES; n++) for (const c of [0, 50, 99]) {
      const s = spot(miss(c), n);
      expect(Math.sign(s.x - SCENE.target)).toBe(Math.sign(s.bx - SCENE.radarX));
      expect(s.x).toBeGreaterThanOrEqual(10);
      expect(s.x).toBeLessThanOrEqual(SCENE.w - 10);
      expect(onRadar(s)).toBeLessThan(SCENE.radarR);
    }
  });
  it("never hides a 99% miss under the target", () => {
    expect(Math.abs(spot(miss(99), 0).x - SCENE.target)).toBeGreaterThan(12);
  });
});

describe("flags", () => {
  it("stacks guesses that miss by the same amount", () => {
    const shots = Array.from({ length: MAX_GUESSES }, () => miss(0));
    expect(shots.map((_, n) => flagLevel(shots, n))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it("leaves flags that are apart on the ground", () => {
    expect([0, 1, 2].map((n) => flagLevel([miss(0), miss(0), miss(60)], n))).toEqual([0, 0, 0]);
  });
});

describe("the ship's report", () => {
  const columns = [{ key: "from", label: "From" }, { key: "year", label: "Year" }] as Column[];
  const hint = (from: "hit" | "warm" | "cold", year: "hit" | "warm" | "cold"): Hint => ({ item: { id: "a", name: "A" } as Hint["item"], correct: false, closeness: 40, cells: [{ key: "from", text: "", heat: from }, { key: "year", text: "", heat: year }] });
  it("names what matched, then what was near, then nothing", () => {
    expect(report(hint("hit", "warm"), columns)).toBe("40% close. Match: From.");
    expect(report(hint("cold", "warm"), columns)).toBe("40% close. Near: Year.");
    expect(report(hint("cold", "cold"), columns)).toBe("40% close. Nothing matches.");
  });
});

it("ends on a hit or when the bombs run out", () => {
  expect(isOver([miss(99)])).toBe(false);
  expect(isOver([{ closeness: 100, correct: true }])).toBe(true);
  expect(isOver(Array.from({ length: MAX_GUESSES }, () => miss(1)))).toBe(true);
});
