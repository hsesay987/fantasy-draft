import { describe, expect, it } from "vitest";
import * as J from "../../topicDraft/formats/jeopardy";
import { overFace, type Shape } from "../shapes";
import { summitLayout } from "./summit";

const cat = (n: number) => ({ id: `c${n}`, name: `Cat ${n}`, clues: J.VALUES.map((_, r) => ({ q: `Question ${n}-${r}?`, right: `Right ${n}-${r}`, wrong: [`W1 ${n}-${r}`, `W2 ${n}-${r}`, `W3 ${n}-${r}`] })) });
const fresh = () => J.init({ players: ["YOU"], categories: [1, 2, 3, 4].map(cat) as never, seed: 7 });
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const ids = (s: Shape[]) => s.flatMap((x) => (x.id ? [x.id] : []));

describe("summitLayout", () => {
  it("shows the board to pick from, with every open clue tappable", () => {
    const out = summitLayout({ s: fresh(), seen: 0 });
    expect(ids(out)).toHaveLength(16);
    expect(ids(out)[0]).toBe("cell:0");
    expect(texts(out)).toEqual(expect.arrayContaining(["Cat 1", "100M", "Pick a clue"]));
  });

  it("asks an open clue with its choices and gives nothing away", () => {
    const s = J.choose(fresh(), "YOU", 0);
    const out = summitLayout({ s, seen: 0 });
    expect(texts(out).join(" ")).toContain("Question");
    expect(ids(out)).toEqual(["opt:0", "opt:1", "opt:2", "opt:3"]);
    expect(texts(out)).not.toContain("RIGHT");
  });

  it("reveals the answer after a pick until Continue", () => {
    const s0 = J.choose(fresh(), "YOU", 0);
    const s = J.answer(s0, "YOU", s0.cells[0]!.options.find((o) => o !== s0.cells[0]!.answer)!);
    const out = summitLayout({ s, seen: 0 });
    expect(texts(out)).toEqual(expect.arrayContaining(["RIGHT", "NOPE", "-100M"]));
    expect(ids(out)).toEqual(["continue"]);
    expect(ids(summitLayout({ s, seen: 1 }))).toHaveLength(15);
  });

  it("leaves the face clear on the board, a clue, a reveal and the end", () => {
    let s = fresh();
    expect(overFace(summitLayout({ s, seen: 0 }))).toEqual([]);
    s = J.choose(s, "YOU", 5);
    expect(overFace(summitLayout({ s, seen: 0 }))).toEqual([]);
    s = J.answer(s, "YOU", s.cells[5]!.answer);
    expect(overFace(summitLayout({ s, seen: 0 }))).toEqual([]);
    for (let i = 0; i < 16; i++) if (!s.cells[i]!.done) { s = J.choose(s, "YOU", i); s = J.answer(s, "YOU", s.cells[i]!.answer); }
    expect(s.done).toBe(true);
    const end = summitLayout({ s, seen: 16 });
    expect(overFace(end)).toEqual([]);
    expect(texts(end)).toEqual(expect.arrayContaining(["16 of 16 right"]));
  });
});

describe("summitLayout against the AI", () => {
  const duel = () => J.init({ players: ["You", "Rival AI"], categories: [1, 2, 3, 4].map(cat) as never, seed: 7 });

  it("shows both scores and lets only the player pick on their turn", () => {
    const s = duel();
    const mine = summitLayout({ s, seen: 0, me: "You" });
    expect(texts(mine)).toContain("You 0M · Rival AI 0M");
    expect(ids(mine)).toHaveLength(16);
    let t = J.choose(s, "You", 0);
    t = J.answer(t, "You", t.cells[0]!.answer);
    const theirs = summitLayout({ s: t, seen: 1, me: "You" });
    expect(texts(theirs)).toContain("Rival AI is picking…");
    expect(ids(theirs)).toEqual([]);
    expect(overFace(theirs)).toEqual([]);
    const clue = J.choose(t, "Rival AI", 1);
    expect(ids(summitLayout({ s: clue, seen: 1, me: "You" }))).toEqual([]);
  });
});
