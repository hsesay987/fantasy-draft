import { describe, expect, it } from "vitest";
import { answer, type RungState } from "../../toprung/engine";
import { toprungLayout } from "./toprung";
import { overFace, wrapText, type Shape } from "../shapes";

const q = (n: number) => ({ q: `Question number ${n}?`, options: [`A${n}`, `B${n}`, `C${n}`, `D${n}`], answer: `B${n}` });
const fresh = (): RungState => ({ rung: 1, questions: Array.from({ length: 12 }, (_, i) => q(i + 1)), spares: [null, null, null, null], used: [], hidden: [], poll: null, picks: [], status: "climbing", points: 0, seed: 1 });
const texts = (shapes: Shape[]) => shapes.flatMap((s) => (s.kind === "text" ? [s.text] : []));
const ids = (shapes: Shape[]) => shapes.flatMap((s) => (s.id ? [s.id] : []));

describe("wrapText", () => {
  it("breaks on spaces within the width and never loses a word", () => {
    expect(wrapText("one two three four", 9)).toEqual(["one two", "three", "four"]);
    expect(wrapText("supercalifragilistic", 5)).toEqual(["supercalifragilistic"]);
  });
});

describe("toprungLayout", () => {
  it("leaves the player's face clear at every step", () => {
    const s = fresh();
    expect(overFace(toprungLayout({ s, beat: null }))).toEqual([]);
    expect(overFace(toprungLayout({ s: answer(s, "B1"), beat: { was: s, choice: "B1", open: false } }))).toEqual([]);
    expect(overFace(toprungLayout({ s: answer(s, "B1"), beat: { was: s, choice: "B1", open: true } }))).toEqual([]);
    expect(overFace(toprungLayout({ s: answer(s, "A1"), beat: null }))).toEqual([]);
  });

  it("asks the question at the top with four tappable answers and a 12-rung ladder", () => {
    const shapes = toprungLayout({ s: fresh(), beat: null });
    expect(texts(shapes).join(" ")).toContain("Question number 1?");
    expect(ids(shapes)).toEqual(["opt:0", "opt:1", "opt:2", "opt:3"]);
    expect(shapes.filter((x) => x.id === undefined && x.kind === "box" && x.w === 72)).toHaveLength(12);
  });

  it("holds an answer without showing which is right until the beat opens", () => {
    const s = fresh();
    const held = toprungLayout({ s: answer(s, "B1"), beat: { was: s, choice: "B1", open: false } });
    expect(ids(held)).toEqual([]);
    expect(texts(held)).not.toContain("RIGHT");
    const open = toprungLayout({ s: answer(s, "B1"), beat: { was: s, choice: "B1", open: true } });
    expect(texts(open)).toContain("RIGHT");
    expect(ids(open)).toEqual(["next"]);
    expect(texts(open)).toContain("Top Rung · rung 1 · 100");
  });

  it("drops options Cut Two took and shows how the climb ended", () => {
    const cut = { ...fresh(), hidden: ["A1", "C1"] };
    expect(ids(toprungLayout({ s: cut, beat: null }))).toEqual(["opt:1", "opt:3"]);
    const fell = answer(fresh(), "A1");
    const end = toprungLayout({ s: fell, beat: null });
    expect(texts(end)).toEqual(expect.arrayContaining(["Fell at rung 1", "0 points"]));
    expect(ids(end)).toEqual([]);
    expect(texts(toprungLayout({ s: fell, beat: { was: fresh(), choice: "A1", open: true } }))).toEqual(expect.arrayContaining(["Fell at rung 1", "NOPE", "RIGHT"]));
  });
});
