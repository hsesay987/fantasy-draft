import { describe, expect, it } from "vitest";
import { overFace, type Shape } from "../shapes";
import { npatLayout, type NpatReelView } from "./npat";

const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const base: NpatReelView = { phase: "intro", letter: "K", cat: 0, cats: 5, category: "", typed: "", left: 20, depth: 0, points: 0 };

describe("npatLayout", () => {
  it("opens on the day's rules before the dig starts", () => {
    expect(texts(npatLayout(base))).toEqual(expect.arrayContaining(["One letter, five categories", "Tap Start"]));
  });

  it("draws the letter, then asks a category with the answer being typed and the clock", () => {
    expect(texts(npatLayout({ ...base, phase: "reel" }))).toContain("Drawing the letter…");
    const out = npatLayout({ ...base, phase: "ask", cat: 1, category: "Country", typed: "Kenya", left: 7 });
    expect(texts(out)).toEqual(expect.arrayContaining(["Letter K · 2/5", "Country", "Starts with K", "Kenya", "7s"]));
  });

  it("checks, then shows the gem and the points", () => {
    expect(texts(npatLayout({ ...base, phase: "judge", category: "Animal", typed: "Kudu" }))).toContain("Checking…");
    const out = npatLayout({ ...base, phase: "verdict", category: "Animal", typed: "Kudu", verdict: { gem: "Amethyst", tier: "Solid", points: 30, text: "Kudu" } });
    expect(texts(out)).toEqual(expect.arrayContaining(["Amethyst!", "Solid · +30", "You said Kudu"]));
    const miss = npatLayout({ ...base, phase: "verdict", category: "Animal", verdict: { gem: null, points: 0, text: "Zebra", note: "Doesn't start with K." } });
    expect(texts(miss)).toEqual(expect.arrayContaining(["No gem", "Doesn't start with K."]));
  });

  it("ends on the depth, the zone and every answer", () => {
    const out = npatLayout({ ...base, phase: "end", depth: 1200, points: 140, end: { zone: "Clay beds", max: 500, rows: [["Country", "Kenya", "+30"], ["Animal", "—", "miss"]] } });
    expect(texts(out)).toEqual(expect.arrayContaining(["1,200 m deep", "140 / 500 · Clay beds", "Country: Kenya +30", "Animal: — miss"]));
  });

  it("leaves the face clear in every phase", () => {
    const v = { gem: "Coal", tier: "Common", points: 10, text: "Kangaroo", note: "Not on our list." };
    for (const p of [base, { ...base, phase: "reel" as const }, { ...base, phase: "ask" as const, category: "Thing", typed: "Kettle" }, { ...base, phase: "judge" as const, typed: "Kettle" }, { ...base, phase: "verdict" as const, verdict: v },
      { ...base, phase: "end" as const, end: { zone: "Topsoil", max: 500, rows: Array.from({ length: 5 }, (_, i) => [`C${i}`, "x", "+10"] as [string, string, string]) } }])
      expect(overFace(npatLayout(p))).toEqual([]);
  });
});
