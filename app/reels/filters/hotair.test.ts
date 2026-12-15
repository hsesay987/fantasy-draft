import { describe, expect, it } from "vitest";
import * as FD from "../../topicDraft/formats/feud";
import { overFace, type Shape } from "../shapes";
import { hotairLayout } from "./hotair";

const survey = (n: number) => ({ q: `Name a thing number ${n}`, answers: ["Alpha", "Bravo", "Charlie", "Delta", "Echo"].map((a) => `${a}${n}`), decoys: [`Zulu${n}`] });
const fresh = () => FD.init({ players: ["YOU"], surveys: [1, 2].map(survey), rounds: 2, seed: 3 });
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const ids = (s: Shape[]) => s.flatMap((x) => (x.id ? [x.id] : []));

describe("hotairLayout", () => {
  it("asks the survey with a hidden board of five", () => {
    const s = fresh();
    const out = hotairLayout({ s, seen: 0 });
    expect(texts(out).join(" ")).toContain(s.rounds[0]!.q.slice(0, 10));
    expect(texts(out).filter((t) => t === "????")).toHaveLength(5);
    expect(texts(out)).toContain("Strikes 0/3");
    expect(ids(out)).toEqual([]);
  });

  it("opens a named answer and lists misses", () => {
    let s = fresh();
    const top = s.rounds[0]!.board[0]!;
    s = FD.choose(s, "YOU", top);
    s = FD.choose(s, "YOU", "Nonsense words");
    const out = hotairLayout({ s, seen: 0 });
    expect(texts(out)).toEqual(expect.arrayContaining([top, "+50", "Strikes 1/3", "Not on the board: Nonsense words"]));
    expect(texts(out).filter((t) => t === "????")).toHaveLength(4);
  });

  it("shows the whole board after a round until Continue", () => {
    let s = fresh();
    for (const w of ["qqq one", "qqq two", "qqq three"]) s = FD.choose(s, "YOU", w);
    expect(s.round).toBe(1);
    const out = hotairLayout({ s, seen: 0 });
    expect(texts(out)).toEqual(expect.arrayContaining(["Round over", "Alpha1", "Echo1"]));
    expect(ids(out)).toEqual(["continue"]);
    expect(texts(hotairLayout({ s, seen: 1 }))).toContain("Strikes 0/3");
  });

  it("leaves the face clear while playing, after a round and at the end", () => {
    let s = fresh();
    expect(overFace(hotairLayout({ s, seen: 0 }))).toEqual([]);
    s = FD.choose(s, "YOU", "Nonsense words");
    expect(overFace(hotairLayout({ s, seen: 0 }))).toEqual([]);
    for (const a of s.rounds[0]!.board) s = FD.choose(s, "YOU", a);
    expect(overFace(hotairLayout({ s, seen: 0 }))).toEqual([]);
    for (const a of s.rounds[1]!.board) s = FD.choose(s, "YOU", a);
    expect(s.done).toBe(true);
    const end = hotairLayout({ s, seen: 1 });
    expect(overFace(end)).toEqual([]);
    expect(texts(end)).toEqual(expect.arrayContaining(["250 pts", "10 of 10 answers found"]));
  });
});

describe("hotairLayout against the AI", () => {
  it("shows both scores and whose turn it is", () => {
    let s = FD.init({ players: ["You", "Rival AI"], surveys: [1, 2].map(survey), rounds: 2, seed: 3 });
    expect(texts(hotairLayout({ s, seen: 0, me: "You" }))).toEqual(expect.arrayContaining(["You 0 · Rival AI 0", "Your turn"]));
    s = FD.choose(s, "You", s.rounds[0]!.board[0]!);
    const out = hotairLayout({ s, seen: 0, me: "You" });
    expect(texts(out)).toEqual(expect.arrayContaining(["You 50 · Rival AI 0", "Rival AI is answering…"]));
    expect(overFace(out)).toEqual([]);
  });
});
