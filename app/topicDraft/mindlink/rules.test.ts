import { describe, expect, it } from "vitest";
import { JUDGE_PAIRS, groupAnswers, isEcho, judgePairs, linked, mergeGroups, tally, type Group } from "./rules";

const g = (lead: string, members: string[], spellings = [lead]): Group => ({ lead, spellings, members });

describe("isEcho", () => {
  it("catches a used word typed again, plural or more specific", () => {
    expect(isEcho("Skies", ["Sky"])).toBe(true);
    expect(isEcho("blue sky", ["Sky"])).toBe(true);
  });
  it("lets a new word through, and a blank is not an echo", () => {
    expect(isEcho("Blue", ["Sky"])).toBe(false);
    expect(isEcho("", ["Sky"])).toBe(false);
  });
});

describe("groupAnswers", () => {
  const order = ["Ann", "Bob", "Cy", "Dee", "Eve"];
  it("groups exact matches and pulls out blanks and echoes", () => {
    const r = groupAnswers({ Ann: "Blue", Bob: "blue", Cy: "Blu", Dee: "", Eve: "Sky" }, order, ["Ocean", "Sky"]);
    expect(r.groups).toEqual([g("Blue", ["Ann", "Bob"], ["Blue", "blue"]), g("Blu", ["Cy"])]);
    expect(r.blank).toEqual(["Dee"]);
    expect(r.echo).toEqual(["Eve"]);
  });
  it("leads with the most-typed spelling, first typed on a tie", () => {
    const r = groupAnswers({ Ann: "blue", Bob: "Blue", Cy: "Blue", Dee: "BLUE" }, order, []);
    expect(r.groups[0]!.lead).toBe("Blue");
    const t = groupAnswers({ Ann: "blue", Bob: "Blue" }, order, []);
    expect(t.groups[0]!.lead).toBe("blue");
  });
  it("joins a more specific word to a bigger group, lead against lead, never chaining", () => {
    const r = groupAnswers({ Ann: "Diet Coke", Bob: "Coke", Cy: "Coke Zero", Dee: "coke" }, order, []);
    expect(r.groups).toHaveLength(2);
    expect(r.groups[0]!.lead).toBe("Coke");
    expect(r.groups[0]!.members.sort()).toEqual(["Ann", "Bob", "Dee"]);
    expect(r.groups[1]).toEqual(g("Coke Zero", ["Cy"]));
  });
  it("leads a same-size merge with the shorter, more general spelling, whatever the typing order", () => {
    for (const answers of [{ Ann: "Diet Coke", Bob: "Coke" }, { Ann: "Coke", Bob: "Diet Coke" }]) {
      const r = groupAnswers(answers, ["Ann", "Bob"], []);
      expect(r.groups).toHaveLength(1);
      expect(r.groups[0]!.lead).toBe("Coke");
    }
    // With "Coke" as the root either way, "Coke Zero" (not the same thing as "Coke") stays apart.
    for (const answers of [{ Ann: "Diet Coke", Bob: "Coke", Cy: "Coke Zero" }, { Ann: "Coke Zero", Bob: "Diet Coke", Cy: "Coke" }]) {
      const r = groupAnswers(answers, ["Ann", "Bob", "Cy"], []);
      expect(r.groups.map((x) => x.lead).sort()).toEqual(["Coke", "Coke Zero"]);
    }
  });
  it("keeps unrelated same-size groups in typing order", () => {
    const r = groupAnswers({ Ann: "Strawberry", Bob: "Fig" }, ["Ann", "Bob"], []);
    expect(r.groups.map((x) => x.lead)).toEqual(["Strawberry", "Fig"]);
  });
  it("only counts a player's own answer, never an inherited key", () => {
    const answers = Object.create({ Bob: "Blue" }) as Record<string, string>;
    answers.Ann = "Blue";
    const r = groupAnswers(answers, ["Ann", "Bob"], []);
    expect(r.groups).toEqual([g("Blue", ["Ann"])]);
    expect(r.blank).toEqual([]);
  });
  it("does not chain through a group that already joined another", () => {
    // "Big red apple" matches "Red apple" (which joined "Apple"), and also "Apple" itself; it joins the root only.
    const r = groupAnswers({ Ann: "Apple", Bob: "apple", Cy: "Red apple", Dee: "Big red apple" }, order, []);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.lead).toBe("Apple");
  });
});

describe("judgePairs", () => {
  it("finds close leads", () => {
    // Dodge's close() allows no typo in a word shorter than 4 letters, so "Blu" vs "Blue" is not a close call.
    const r = groupAnswers({ Ann: "Purple", Bob: "purple", Cy: "Purpl", Dee: "Red" }, ["Ann", "Bob", "Cy", "Dee"], []);
    expect(judgePairs(r.groups)).toEqual([[0, 1]]);
    expect(judgePairs(groupAnswers({ Ann: "Blue", Bob: "Blu" }, ["Ann", "Bob"], []).groups)).toEqual([]);
  });
  it("returns at most JUDGE_PAIRS pairs, biggest groups first", () => {
    const groups = ["pepperoni", "peperoni", "pepperonni", "peppperoni", "pepparoni", "pepperony"].map((w, i) => g(w, i === 5 ? ["a", "b"] : [`p${i}`]));
    const pairs = judgePairs(groups);
    expect(JUDGE_PAIRS).toBe(10);
    expect(pairs.length).toBe(10);
    expect(pairs[0]![0]).toBe(5);
    const twelve = "abcdefghijkl".split("").map((c, i) => g(`pepperon${c}`, [`p${i}`]));
    expect(judgePairs(twelve)).toHaveLength(10);
  });
});

describe("mergeGroups", () => {
  it("merges judged pairs, keeping the bigger group's lead", () => {
    const groups = [g("Blu", ["Cy"]), g("Blue", ["Ann", "Bob"]), g("Red", ["Dee"])];
    const r = mergeGroups(groups, [[0, 1]]);
    expect(r).toHaveLength(2);
    expect(r[0]!.lead).toBe("Blue");
    expect(r[0]!.members.sort()).toEqual(["Ann", "Bob", "Cy"]);
    expect(r[0]!.spellings).toEqual(["Blue", "Blu"]);
    expect(r[1]!.lead).toBe("Red");
  });
  it("keeps the lower index's lead on a size tie", () => {
    expect(mergeGroups([g("Blu", ["Cy"]), g("Blue", ["Ann"])], [[1, 0]])[0]!.lead).toBe("Blu");
  });
});

describe("tally", () => {
  const cands = ["Sea", "Sun", "Sand"];
  it("takes the top n by votes", () => {
    expect(tally(cands, { a: ["Sand", "Sun"], b: ["Sand"], c: ["Sun"], d: ["Sand"] }, {}, 2, 1)).toEqual(["Sand", "Sun"]);
  });
  it("breaks a tie by typers, then by seed", () => {
    expect(tally(cands, { a: ["Sea"], b: ["Sun"] }, { Sea: 1, Sun: 3 }, 1, 1)).toEqual(["Sun"]);
    const first = tally(cands, {}, {}, 1, 42);
    expect(tally(cands, {}, {}, 1, 42)).toEqual(first);
    const picks = new Set(Array.from({ length: 30 }, (_, s) => tally(cands, {}, {}, 1, s)[0]));
    expect(picks.size).toBeGreaterThan(1);
  });
  it("ignores non-candidates, duplicates and picks beyond n", () => {
    const votes = { a: ["Moon", "Sea", "Sea", "Sea"], b: ["Sun", "Sand", "Sand"], c: ["Sun"] };
    // a: Sea once. b (n=1): Sun only. c: Sun.
    expect(tally(cands, votes, {}, 1, 1)).toEqual(["Sun"]);
    expect(tally(cands, { a: ["Sea", "Sand"], b: ["Sea", "Sand"], c: ["Sun"] }, {}, 1, 1)).toEqual(["Sea"]);
  });
});

describe("linked", () => {
  const groups = [g("Blue", ["Ann", "Bob", "Cy"])];
  it("is true when every playing player is in one group", () => {
    expect(linked(groups, [], [], ["Ann", "Bob", "Cy"])).toBe(true);
  });
  it("is false with a blank, an echo or a split", () => {
    expect(linked([g("Blue", ["Ann", "Bob"])], [], ["Cy"], ["Ann", "Bob", "Cy"])).toBe(false);
    expect(linked([g("Blue", ["Ann", "Bob"])], ["Cy"], [], ["Ann", "Bob", "Cy"])).toBe(false);
    expect(linked([g("Blue", ["Ann", "Bob"]), g("Red", ["Cy"])], [], [], ["Ann", "Bob", "Cy"])).toBe(false);
  });
  it("ignores players who are not playing, and needs two players", () => {
    expect(linked([g("Blue", ["Ann", "Bob"]), g("Red", ["Bot"])], [], ["Gone"], ["Ann", "Bob"])).toBe(true);
    expect(linked([g("Blue", ["Ann"])], [], [], ["Ann"])).toBe(false);
  });
});
