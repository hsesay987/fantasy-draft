import { describe, expect, it } from "vitest";
import { overFace, type Shape } from "../shapes";
import { draftCardLayout, draftCardTimes, type DraftCardView } from "./draftCard";

const picks = ["Batman", "Storm", "Thor", "Rogue", "Vision", "Cyborg"].map((name) => ({ name, src: null }));
const base: DraftCardView = { title: "Stop an Alien Invasion", me: "You", picks, shown: 0, result: null };
const result = { score: 78, place: 1, of: 2, winner: "You", line: "Brains and brawn in equal measure." };
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const pics = (s: Shape[]) => s.flatMap((x) => (x.kind === "picture" ? [x.label] : []));

describe("draftCardLayout", () => {
  it("opens on the mission with nothing revealed yet", () => {
    const out = draftCardLayout(base);
    expect(texts(out)).toEqual(expect.arrayContaining(["Stop an Alien Invasion", "Your team"]));
    expect(pics(out)).toEqual([]);
  });

  it("reveals the picks one at a time", () => {
    expect(pics(draftCardLayout({ ...base, shown: 2 }))).toEqual(["Batman", "Storm"]);
    expect(pics(draftCardLayout({ ...base, shown: 6 }))).toEqual(picks.map((p) => p.name));
  });

  it("then the score, the place and the verdict", () => {
    const out = draftCardLayout({ ...base, shown: 6, result });
    expect(texts(out)).toEqual(expect.arrayContaining(["78", "You win! · 1st of 2"]));
    expect(texts(out).join(" ")).toContain("Brains and brawn");
    const lost = draftCardLayout({ ...base, shown: 6, result: { ...result, place: 2, winner: "Rival AI" } });
    expect(texts(lost)).toContain("Rival AI wins · 2nd of 2");
  });

  it("times the reveal from when filming starts", () => {
    const t = draftCardTimes(6);
    expect(t.shownAt(0)).toBe(0);
    expect(t.shownAt(t.first)).toBe(1);
    expect(t.shownAt(t.first + 5 * t.step)).toBe(6);
    expect(t.shownAt(t.scoreAt + 10_000)).toBe(6);
    expect(t.scoreAt).toBeGreaterThan(t.first + 5 * t.step);
    expect(t.doneAt).toBeGreaterThan(t.scoreAt);
  });

  it("leaves the face clear at every step, for small and big teams", () => {
    for (const n of [1, 3, 6, 8]) {
      const v = { ...base, picks: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, src: null })) };
      for (const shown of [0, n]) expect(overFace(draftCardLayout({ ...v, shown }))).toEqual([]);
      expect(overFace(draftCardLayout({ ...v, shown: n, result }))).toEqual([]);
    }
  });
});
