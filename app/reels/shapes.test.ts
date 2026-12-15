import { describe, expect, it } from "vitest";
import { endCard, hit, mark, type Shape } from "./shapes";

const box = (id: string | undefined, x: number, y: number): Shape => ({ kind: "box", x, y, w: 100, h: 100, fill: "#000", ...(id ? { id } : {}) });

describe("hit", () => {
  it("finds the shape under a point and ignores shapes without an id", () => {
    const shapes = [box("a", 0, 0), box(undefined, 50, 50)];
    expect(hit(shapes, 60, 60)).toBe("a");
    expect(hit(shapes, 300, 300)).toBeNull();
  });
  it("picks the later shape where two overlap", () => {
    expect(hit([box("a", 0, 0), box("b", 50, 50)], 60, 60)).toBe("b");
  });
});

describe("mark and end card", () => {
  it("carry TopPic's name and the call to play", () => {
    expect(mark().some((s) => s.kind === "text" && s.text === "toppic.io")).toBe(true);
    expect(endCard().some((s) => s.kind === "text" && s.text === "Play it at toppic.io")).toBe(true);
  });
});
