import { describe, expect, it } from "vitest";
import { PEEP_LANES, peckWinner, spriteLanes, peckValue, peckSource } from "./peckBoard";

describe("ladder sprite lanes", () => {
  it("puts close guesses side by side and reuses lanes for far ones", () => {
    expect(spriteLanes([10, 11, 50, 12, null, 51], 4)).toEqual([0, 1, 0, 2, null, 1]);
  });

  it("never passes the last lane, even with 12 guesses bunched together", () => {
    const lanes = spriteLanes(Array.from({ length: 12 }, (_, i) => 40 + i * 0.1), 4);
    expect(Math.max(...lanes.map((l) => l ?? 0))).toBe(PEEP_LANES - 1);
    expect(lanes.slice(0, PEEP_LANES)).toEqual([0, 1, 2, 3]);
    // Overflow spreads evenly across the lanes instead of piling on one.
    const counts = Array.from({ length: PEEP_LANES }, (_, l) => lanes.filter((x) => x === l).length);
    expect(counts).toEqual([3, 3, 3, 3]);
  });

  it("takes a lane freed by a guess that is not close", () => {
    expect(spriteLanes([10, 30, 11], 4)).toEqual([0, 0, 1]);
  });
});

describe("Pecking Order winner", () => {
  const players = ["Ann", "Bob", "Cy", "Di"];
  it("crowns the best player when solo", () => {
    expect(peckWinner(players, { Ann: 100, Bob: 300, Cy: 0, Di: 50 }, null)).toEqual({ kind: "win", label: "Bob", score: 300 });
  });
  it("crowns the best team, not its best player, when teamed", () => {
    // Bob is the top player, but Ann and Cy add up to more.
    const w = peckWinner(players, { Ann: 200, Bob: 300, Cy: 200, Di: 0 }, [["Ann", "Cy"], ["Bob", "Di"]]);
    expect(w.kind).toBe("win");
    expect(w.kind === "win" && w.score).toBe(400);
    expect(w.kind === "win" && w.label).not.toBe("Bob");
  });
  it("calls level teams a tie, and nobody when nobody scored", () => {
    expect(peckWinner(players, { Ann: 100, Bob: 50, Cy: 0, Di: 50 }, [["Ann", "Cy"], ["Bob", "Di"]]).kind).toBe("tie");
    expect(peckWinner(players, {}, null)).toEqual({ kind: "none" });
  });
});

describe("peckValue", () => {
  it("shortens big counts and money: 1.43B, US$2.92B, 37.2M", () => {
    expect(peckValue(1_425_775_850, { fmt: "big" })).toBe("1.43B");
    expect(peckValue(2_923_706_026, { fmt: "big", unit: "US$" })).toBe("US$2.92B");
    expect(peckValue(37_194_000, { fmt: "big" })).toBe("37.19M");
    expect(peckValue(950_000, { fmt: "big" })).toBe("950K");
  });
  it("keeps whole numbers whole and decimals to one place, with the unit after", () => {
    expect(peckValue(17_098_246, { fmt: "int", unit: "km²" })).toBe("17,098,246 km²");
    expect(peckValue(828.04, { fmt: "dec", unit: "m" })).toBe("828 m");
    expect(peckValue(541.3, { fmt: "dec", unit: "m" })).toBe("541.3 m");
    expect(peckValue(720, {})).toBe("720");
  });
});

describe("peckSource", () => {
  it("adds the licence to lists taken from Wikipedia", () => {
    expect(peckSource({ source: "Wikipedia: List of tallest buildings", asOf: "2026-11-13" })).toBe("Wikipedia: List of tallest buildings (CC BY-SA 4.0) · as of 2026-11-13");
    expect(peckSource({ source: "PokéAPI", asOf: "2026-11-13" })).toBe("PokéAPI · as of 2026-11-13");
  });
});
