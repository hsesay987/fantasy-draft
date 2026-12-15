import { describe, expect, it } from "vitest";
import { init, place } from "../../topicDraft/formats/blind";
import { blindLayout } from "./blind";
import { overFace, type Shape } from "../shapes";

const ids = ["a", "b", "c", "d", "e"];
const NAMES: Record<string, string> = { a: "Alpha", b: "Bravo", c: "Charlie", d: "Delta", e: "Echo" };
const byId = (id: string) => ({ name: NAMES[id]!, src: null });
const fresh = () => init({ players: ["YOU"], poolIds: ids, size: 5, weights: {}, seed: 3 });
const texts = (shapes: Shape[]) => shapes.flatMap((s) => (s.kind === "text" ? [s.text] : []));

describe("blindLayout", () => {
  it("leaves the player's face clear while playing and at the end", () => {
    let s = fresh();
    expect(overFace(blindLayout(s, byId))).toEqual([]);
    s = place(s, 1);
    expect(overFace(blindLayout(s, byId))).toEqual([]);
    for (const r of [0, 2, 3, 4]) s = place(s, r);
    expect(overFace(blindLayout(s, byId, ["a", "b", "c", "d", "e"]))).toEqual([]);
  });

  it("puts the item to place in the top band and one open slot per rank under the face", () => {
    const s = fresh();
    const shapes = blindLayout(s, byId);
    const item = shapes.find((x) => x.kind === "picture")!;
    expect(item.kind === "picture" && item.y + item.h).toBeLessThanOrEqual(420);
    expect(item.kind === "picture" && item.label).toBe(NAMES[s.queue[0]!]);
    expect(shapes.filter((x) => x.id?.startsWith("slot:")).map((x) => x.id)).toEqual(["slot:0", "slot:1", "slot:2", "slot:3", "slot:4"]);
  });

  it("shows a placed name in its slot, and that slot can't be tapped again", () => {
    const s0 = fresh();
    const s = place(s0, 0);
    const shapes = blindLayout(s, byId);
    expect(texts(shapes)).toContain(NAMES[s0.queue[0]!]);
    expect(shapes.some((x) => x.id === "slot:0")).toBe(false);
  });

  it("never shows an item before it is revealed", () => {
    const s = place(fresh(), 2);
    const later = s.queue.slice(2).map((id) => NAMES[id]!);
    const shown = texts(blindLayout(s, byId));
    for (const n of later) expect(shown).not.toContain(n);
  });

  it("at the end shows the true order beside the player's and the accuracy", () => {
    let s = fresh();
    for (let r = 4; r >= 0; r--) s = place(s, r);
    expect(s.done).toBe(true);
    const shapes = blindLayout(s, byId, ["a", "b", "c", "d", "e"]);
    expect(shapes.some((x) => x.kind === "picture")).toBe(false);
    expect(texts(shapes).some((t) => /^\d+% right$/.test(t))).toBe(true);
    expect(texts(shapes)).toEqual(expect.arrayContaining(["Alpha", "Echo", "Your order vs the real one"]));
    expect(shapes.some((x) => x.id)).toBe(false);
  });
});
