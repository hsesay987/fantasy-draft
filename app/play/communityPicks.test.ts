import { describe, expect, it } from "vitest";
import { choosePool, pickMissions, pickOptions, type Pick } from "./communityPicks";

const pick = (slug: string, kind: string, extra: Partial<Pick> = {}): Pick => ({ slug, kind, title: `Deck ${slug}`, author: "Ann", ...extra });
const picks: Pick[] = [
  pick("votes001", "vote"),
  pick("board001", "summit"),
  pick("hush0001", "sayless"),
  pick("miss0001", "criteria", { content: { topic: "superheroes", missions: [{ title: "Fastest team", weights: [3, 0, 0, 0, 0, 0] }] } }),
];

describe("community picks in the game's own lists", () => {
  it("lists the picks a game can deal from, as community pools", () => {
    expect(pickOptions(picks, "vote")).toEqual([{ id: "custom:votes001", title: "Deck votes001", blurb: "Community pick · by Ann" }]);
    expect(pickOptions(picks, "partytrivia").map((o) => o.id)).toEqual(["custom:board001"]);
    expect(pickOptions(picks, "toprung").map((o) => o.id)).toEqual(["custom:board001"]);
    expect(pickOptions(picks, "sayless").map((o) => o.id)).toEqual(["custom:hush0001"]);
    expect(pickOptions(picks, "imposter")).toEqual([]);
    expect(pickOptions(picks, "npat")).toEqual([]);
  });

  it("a community pick plays alone: picking it clears the others, and picking a built-in deck clears it", () => {
    const all = ["friends", "food", "films"];
    expect(choosePool(["friends", "food"], "custom:votes001", all)).toEqual(["custom:votes001"]);
    expect(choosePool(["custom:votes001"], "food", all)).toEqual(["food"]);
    expect(choosePool(["custom:votes001"], "custom:votes001", all)).toEqual(["custom:votes001"]);
    expect(choosePool(["custom:votes001"], "*", all)).toEqual(all);
    expect(choosePool(["friends"], "food", all)).toEqual(["friends", "food"]);
  });

  it("joins a topic's draft-mission picks to its missions, each with its own id", () => {
    const two = [...picks, pick("miss0002", "criteria", { content: { topic: "superheroes", missions: [{ title: "Slowest team", weights: [0, 3, 0, 0, 0, 0] }] } })];
    const ms = pickMissions(two, "superheroes");
    expect(ms.map((m) => m.title)).toEqual(["Fastest team", "Slowest team"]);
    expect(new Set(ms.map((m) => m.id)).size).toBe(2);
    expect(ms[0]!.id).toBe("cp-miss0001-0");
    expect(pickMissions(two, "nba")).toEqual([]);
    // A broken pick is dropped, not shown.
    expect(pickMissions([pick("bad00001", "criteria", { content: { topic: "superheroes", missions: [] } })], "superheroes")).toEqual([]);
  });
});
