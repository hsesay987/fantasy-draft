import { describe, expect, it } from "vitest";
import { addMoment, replaySchedule } from "./timeline";

describe("timeline", () => {
  it("skips a state that didn't change", () => {
    const a = { n: 1 };
    expect(addMoment(addMoment([], a, 0), a, 10)).toHaveLength(1);
    expect(addMoment(addMoment([], a, 0), { n: 2 }, 10)).toHaveLength(2);
  });
});

describe("replaySchedule", () => {
  it("holds each moment 1.5 seconds", () => {
    const t = [{ at: 0, state: "a" }, { at: 5, state: "b" }];
    expect(replaySchedule(t)).toEqual([{ state: "a", from: 0, to: 1500 }, { state: "b", from: 1500, to: 3000 }]);
  });
  it("never runs past 30 seconds, keeping the first and last moments", () => {
    const t = Array.from({ length: 50 }, (_, i) => ({ at: i, state: i }));
    const out = replaySchedule(t);
    expect(out.at(-1)!.to).toBeLessThanOrEqual(30_000);
    expect(out[0]!.state).toBe(0);
    expect(out.at(-1)!.state).toBe(49);
    expect(out.map((x) => x.state)).toEqual([...out.map((x) => x.state)].sort((a, b) => a - b));
  });
  it("is empty for an empty timeline", () => {
    expect(replaySchedule([])).toEqual([]);
  });
});
