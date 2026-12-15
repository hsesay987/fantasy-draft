import { describe, expect, it } from "vitest";
import { guessRank, init, next, pickName, QUESTION_MS, redactFor, type PeckQuestion } from "../../topicDraft/formats/pecking";
import { overFace, type Shape } from "../shapes";
import { peckingLayout } from "./pecking";

const pool = ["Alpha", "Bravo", "Charlie", "Delta"].map((name, i) => ({ name, span: [i + 1, i + 1] as [number, number] }));
const rankQ: PeckQuestion = { kind: "rank", list: "fx", title: "Fixture", stat: "Score", size: 20, item: "Charlie", answer: { span: [3, 3], names: ["Charlie"], value: 9 } };
const nameQ: PeckQuestion = { kind: "name", list: "fx", title: "Fixture", stat: "Score", size: 20, at: 2, answer: { span: [2, 2], names: ["Bravo"], value: 8 }, pool };
const T = 1_000_000;
const game = () => init({ players: ["You"], lists: [], mode: "mixed", count: 2, seed: 1, now: T, questions: [rankQ, nameQ] });
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));

describe("peckingLayout", () => {
  it("asks a rank question with the pick so far and the clock", () => {
    const out = peckingLayout({ v: redactFor(game(), "You"), me: "You", rank: 7, text: "", now: T + 8_000 });
    expect(texts(out)).toEqual(expect.arrayContaining(["Pecking Order · 1/2", "Where does Charlie rank", "#7 of 20", "12s"]));
  });

  it("asks a name question with the name being typed", () => {
    let s = guessRank(game(), "You", 3, T + 1000);
    s = next(s, T + 2000);
    const out = peckingLayout({ v: redactFor(s, "You"), me: "You", rank: 10, text: "Bra", now: T + 3000 });
    expect(texts(out).join(" ")).toContain("Who's #2 by Score?");
    expect(texts(out)).toContain("Bra");
  });

  it("reveals the answer with the player's guess and points", () => {
    const s = guessRank(game(), "You", 5, T + 1000);
    const out = peckingLayout({ v: redactFor(s, "You"), me: "You", rank: 5, text: "", now: T + 2000 });
    expect(texts(out)).toEqual(expect.arrayContaining(["Answer: #3", "You: #5"]));
    expect(texts(out).some((t) => /^\+\d+$/.test(t))).toBe(true);
  });

  it("ends on the total and the answers", () => {
    let s = guessRank(game(), "You", 3, T + 1000);
    s = next(s, T + 2000);
    s = pickName(s, "You", "Bravo", T + 3000);
    s = next(s, T + 4000);
    expect(s.done).toBe(true);
    const out = peckingLayout({ v: redactFor(s, "You"), me: "You", rank: 10, text: "", now: T + 5000 });
    expect(texts(out)).toEqual(expect.arrayContaining(["200 / 200", "Charlie #3 · +100", "#2 Bravo · +100"]));
  });

  it("leaves the face clear while asking, at the reveal and at the end", () => {
    let s = game();
    expect(overFace(peckingLayout({ v: redactFor(s, "You"), me: "You", rank: 10, text: "", now: T + QUESTION_MS - 1 }))).toEqual([]);
    s = guessRank(s, "You", 9, T + 1000);
    expect(overFace(peckingLayout({ v: redactFor(s, "You"), me: "You", rank: 10, text: "", now: T + 1500 }))).toEqual([]);
    s = next(s, T + 2000);
    s = pickName(s, "You", "Zzz Nobody", T + 3000);
    s = next(s, T + 4000);
    expect(overFace(peckingLayout({ v: redactFor(s, "You"), me: "You", rank: 10, text: "", now: T + 5000 }))).toEqual([]);
  });
});
