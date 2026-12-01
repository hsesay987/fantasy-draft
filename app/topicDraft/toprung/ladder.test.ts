import { describe, expect, it } from "vitest";
import { cutTwoOf, ledgePoints, pointsAt, soloPoll, tierOf, toPercents } from "./ladder";

const q = { q: "Capital of France?", options: ["Paris", "Lyon", "Nice", "Lille"], answer: "Paris" };
const sum = (r: Record<string, number>) => Object.values(r).reduce((n, v) => n + v, 0);

describe("ladder", () => {
  it("pays nothing before the first rung and the top prize at the top", () => {
    expect(pointsAt(0)).toBe(0);
    expect(pointsAt(12)).toBe(10000);
  });

  it("keeps only what the last ledge cleared pays", () => {
    expect(ledgePoints(3)).toBe(0);
    expect(ledgePoints(5)).toBe(500);
    expect(ledgePoints(11)).toBe(2500);
  });

  it("maps rungs to tiers three at a time", () => {
    expect(tierOf(1)).toBe(0);
    expect(tierOf(4)).toBe(1);
    expect(tierOf(12)).toBe(3);
  });

  it("turns weights into shares that add up to exactly 100", () => {
    expect(sum(toPercents([["a", 1], ["b", 1], ["c", 1]]))).toBe(100);
  });

  it("polls only the options still on screen, summing to 100", () => {
    const hidden = ["Lyon", "Nice"];
    const poll = soloPoll(q, 5, hidden, 12345);
    expect(Object.keys(poll).sort()).toEqual(["Lille", "Paris"]);
    expect(sum(poll)).toBe(100);
    expect(sum(soloPoll(q, 1, [], 99))).toBe(100);
  });

  it("cuts two distinct wrong options", () => {
    const cut = cutTwoOf(q, 777);
    expect(cut).toHaveLength(2);
    expect(new Set(cut).size).toBe(2);
    expect(cut.every((o) => q.options.includes(o) && o !== q.answer)).toBe(true);
  });
});
