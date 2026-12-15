import { describe, expect, it } from "vitest";
import type { Column } from "../../pinpoint/data";
import { compare } from "../../pinpoint/engine";
import type { Item } from "../../topicDraft/types";
import { overFace, type Shape } from "../shapes";
import { pinpointLayout } from "./pinpoint";

const item = (id: string): Item => ({ id, name: `Name ${id}`, universe: "", archetype: "", stats: {}, tags: [] }) as unknown as Item;
const cols: Column[] = [
  { key: "year", label: "Released", kind: "num", close: 5, fmt: "year" },
  { key: "genre", label: "Genre", kind: "set" },
  { key: "country", label: "Country", kind: "cat" },
];
const facts = { a: { year: 1994, genre: ["crime", "drama"], country: "US" }, b: { year: 1990, genre: ["drama"], country: "US" }, c: { year: 2020, genre: ["comedy"], country: "France" } };
const hint = (g: string) => compare(item(g), item("a"), cols, facts);
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const pictures = (s: Shape[]) => s.flatMap((x) => (x.kind === "picture" ? [x.label] : []));
const base = { topic: "Films", columns: cols, answer: { name: "Name a", src: null } };

describe("pinpointLayout", () => {
  it("leaves the player's face clear before, during and after", () => {
    expect(overFace(pinpointLayout({ ...base, hints: [], over: false }))).toEqual([]);
    expect(overFace(pinpointLayout({ ...base, hints: [hint("c"), hint("b")], over: false }))).toEqual([]);
    expect(overFace(pinpointLayout({ ...base, hints: [hint("c"), hint("b"), hint("a")], over: true }))).toEqual([]);
  });

  it("starts with the guess count and nothing else to give away", () => {
    const out = pinpointLayout({ ...base, hints: [], over: false });
    expect(texts(out)).toEqual(expect.arrayContaining(["Pinpoint · Films", "Guess 1 of 8"]));
    expect(texts(out).join(" ")).not.toContain("Name a");
  });

  it("shows the newest guess's facts with arrows, and the guesses before it", () => {
    const out = pinpointLayout({ ...base, hints: [hint("c"), hint("b")], over: false });
    const t = texts(out);
    expect(t).toEqual(expect.arrayContaining(["Guess 3 of 8", "Name b", "Released", "1990 ↑", "Name c"]));
    expect(t.indexOf("Name b")).toBeLessThan(t.indexOf("Name c"));
    expect(t.join(" ")).not.toContain("Name a");
  });

  it("names the answer with its picture once the game is over", () => {
    const won = pinpointLayout({ ...base, hints: [hint("b"), hint("a")], over: true });
    expect(texts(won)).toEqual(expect.arrayContaining(["Got it in 2!"]));
    expect(pictures(won)).toEqual(["Name a"]);
    const lost = pinpointLayout({ ...base, hints: [hint("b")], over: true });
    expect(texts(lost)).toContain("It was");
  });
});
