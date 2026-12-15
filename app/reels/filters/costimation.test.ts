import { describe, expect, it } from "vitest";
import { overFace, type Shape } from "../shapes";
import { costimationLayout, type CostView } from "./costimation";

const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const product = { name: "Crunchy Peanut Butter 340 g", pic: null, sub: "Walmart · United States", currency: "USD" };
const base: CostView = { round: 1, total: 5, product: null, spinning: false, guess: "", hints: [], altitude: 0, done: false };

describe("costimationLayout", () => {
  it("asks for a spin before a product is drawn", () => {
    expect(texts(costimationLayout(base))).toEqual(expect.arrayContaining(["Costimation · round 1/5", "Spin the wheel"]));
    expect(texts(costimationLayout({ ...base, spinning: true }))).toContain("Spinning…");
  });

  it("shows the product, the guess being typed, hints and the timer", () => {
    const out = costimationLayout({ ...base, product, guess: "4.5", hints: ["It costs between $2 and $8."], left: 9, nudge: "HIGHER! One more try." });
    const t = texts(out);
    expect(t).toEqual(expect.arrayContaining(["USD 4.5", "It costs between $2 and $8.", "HIGHER! One more try.", "9s"]));
    expect(t.join(" ")).toContain("Peanut");
    expect(out.some((s) => s.kind === "picture")).toBe(true);
  });

  it("reveals the price and how close the guess was", () => {
    const out = costimationLayout({ ...base, product, result: { close: 0.82, rank: "SHARP", price: "$3.98", yours: "$4.50", truth: 3.98, guess: 4.5 }, altitude: 0.16 });
    expect(texts(out)).toEqual(expect.arrayContaining(["SHARP · 82% close", "It costs $3.98", "You said $4.50"]));
  });

  it("ends on the altitude and the ranking", () => {
    const out = costimationLayout({ ...base, round: 5, product, done: true, altitude: 0.71, ranking: [["YOU", 0.71], ["Bot", 0.5]], result: { close: 1, rank: "PERFECT", price: "$1", yours: "$1", truth: 1, guess: 1 } });
    expect(texts(out)).toEqual(expect.arrayContaining(["71% altitude", "1. YOU 71%", "2. Bot 50%"]));
  });

  it("leaves the face clear in every phase", () => {
    const r = { close: 0.5, rank: "WARM", price: "$9.99", yours: "$5", truth: 9.99, guess: 5 };
    for (const v of [base, { ...base, spinning: true }, { ...base, product, guess: "12", hints: ["a", "b"], nudge: "LOWER!", left: 3 }, { ...base, product, result: r }, { ...base, product, result: r, done: true, ranking: [["YOU", 0.4] as [string, number]] }])
      expect(overFace(costimationLayout(v))).toEqual([]);
  });
});
