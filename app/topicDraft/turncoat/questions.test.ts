import { describe, expect, it } from "vitest";
import { TURNCOAT_QUESTIONS as Q } from "./questions";

describe("Turncoat questions", () => {
  it("has about 100, each with its own id and text", () => {
    expect(Q.length).toBeGreaterThanOrEqual(100);
    expect(new Set(Q.map((x) => x.id)).size).toBe(Q.length);
    expect(new Set(Q.map((x) => x.q.toLowerCase())).size).toBe(Q.length);
  });
  it("fits a phone, and has two different sides", () => {
    for (const x of Q) {
      expect(x.q.length, x.q).toBeLessThanOrEqual(80);
      expect(x.a.length, x.a).toBeLessThanOrEqual(28);
      expect(x.b.length, x.b).toBeLessThanOrEqual(28);
      expect(x.a).not.toBe(x.b);
      expect(x.id.length).toBeLessThanOrEqual(40); // the server cuts ids it is asked to avoid at 40
    }
  });
});
