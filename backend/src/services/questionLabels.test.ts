import { describe, expect, it } from "vitest";
import { LABEL_MAX, LEVELS, cleanLabelName, parseClassify, reviewWhere } from "./questionLabels";

describe("question labels", () => {
  it("cleans a label name: trimmed, single spaces, 1 to 30 characters", () => {
    expect(cleanLabelName("  Sports   nerds ")).toBe("Sports nerds");
    expect(cleanLabelName("")).toBeNull();
    expect(cleanLabelName("   ")).toBeNull();
    expect(cleanLabelName(42)).toBeNull();
    expect(cleanLabelName("x".repeat(31))).toBeNull();
    expect(cleanLabelName("x".repeat(30))).toHaveLength(30);
  });

  it("has three levels", () => {
    expect(LEVELS).toEqual([{ value: 1, name: "Easy" }, { value: 2, name: "Medium" }, { value: 3, name: "Hard" }]);
    expect(LABEL_MAX).toBe(40);
  });
});

describe("parseClassify", () => {
  const known = ["l1", "l2"];
  it("takes a kind, an id, a level (or null to clear) and known labels", () => {
    expect(parseClassify({ kind: "survey", id: "s1", level: 2, labels: ["l2", "l1", "l2"] }, known)).toEqual({ kind: "survey", id: "s1", level: 2, labels: ["l2", "l1"] });
    expect(parseClassify({ kind: "category", id: "c1", level: null }, known)).toEqual({ kind: "category", id: "c1", level: null });
    expect(parseClassify({ kind: "category", id: "c1", labels: [] }, known)).toEqual({ kind: "category", id: "c1", labels: [] });
  });
  it("refuses anything else", () => {
    expect(parseClassify({ kind: "clue", id: "c1", level: 1 }, known)).toBeNull();
    expect(parseClassify({ kind: "survey", level: 1 }, known)).toBeNull();
    expect(parseClassify({ kind: "survey", id: "s1", level: 4 }, known)).toBeNull();
    expect(parseClassify({ kind: "survey", id: "s1", labels: ["nope"] }, known)).toBeNull();
    expect(parseClassify({ kind: "survey", id: "s1", labels: "l1" }, known)).toBeNull();
    expect(parseClassify({ kind: "survey", id: "s1" }, known)).toBeNull(); // nothing to change
  });
});

describe("reviewWhere", () => {
  it("filters by topic, status, level and label", () => {
    expect(reviewWhere({ status: "active" })).toEqual({ retired: false });
    expect(reviewWhere({ status: "all", pool: "nba", level: 2, label: "l1" })).toEqual({ pool: "nba", level: 2, labels: { has: "l1" } });
    expect(reviewWhere({ status: "flagged", level: "none" })).toEqual({ flagged: true, level: null });
    expect(reviewWhere({ status: "retired" })).toEqual({ retired: true });
  });
});
