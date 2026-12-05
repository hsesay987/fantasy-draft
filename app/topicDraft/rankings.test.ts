import { describe, expect, it } from "vitest";
import { FORMATS, PARTY_GAMES, ROOM_GAMES } from "../play/formats";
import { TOPICS } from "../play/categories";
import { builtInLists, checkRankList, GAME_TITLES, listText, statOfList, wilson } from "./rankings";
import { getCatalog } from "./catalogs";
import { statDefs } from "./stats";

const typed = (k: number) => Array.from({ length: k }, (_, i) => ({ name: `Pick ${i + 1}` }));

describe("wilson score", () => {
  it("is 0 with no votes and trusts many votes over few", () => {
    expect(wilson(0, 0)).toBe(0);
    expect(wilson(3, 0)).toBeLessThan(wilson(300, 10));
    expect(wilson(10, 0)).toBeGreaterThan(wilson(10, 5));
    expect(wilson(5, 5)).toBeGreaterThan(0);
  });
});

describe("built-in lists", () => {
  const lists = builtInLists();
  it("names every game the way the games page does", () => {
    const all = [...FORMATS, ...PARTY_GAMES, ...ROOM_GAMES];
    expect(Object.fromEntries(all.map((f) => [f.id, f.title]))).toEqual(GAME_TITLES);
    expect(lists.find((l) => l.slug === "games")!.entries).toHaveLength(all.length);
  });
  it("has every topic, and one list of things per topic with its own catalog", () => {
    expect(lists.find((l) => l.slug === "topics")!.entries.map((e) => e.key)).toEqual(TOPICS.map((t) => t.id));
    const heroes = lists.find((l) => l.slug === "topic-superheroes")!;
    expect(heroes).toMatchObject({ kind: "category", topicId: "superheroes", title: "Best of Superheroes" });
    expect(heroes.entries.find((e) => e.name === "Superman")).toMatchObject({ key: "superman", imageQuery: expect.stringContaining("Superman") });
    expect(lists.some((l) => l.slug === "topic-fictional" || l.slug === "topic-nfl")).toBe(false);
    for (const l of lists) expect(new Set(l.entries.map((e) => e.key)).size).toBe(l.entries.length);
  });
  it("has a stat list per topic for each stat people rate by opinion, with everything in the topic", () => {
    const power = lists.find((l) => l.slug === "stat-superheroes-power")!;
    expect(power).toMatchObject({ kind: "stat", topicId: "superheroes", title: "Strongest: Superheroes" });
    expect(power.entries).toHaveLength(getCatalog("superheroes").length);
    expect(power.entries.find((e) => e.name === "Superman")).toMatchObject({ key: "superman", entitySlug: "superman" });
    expect(statOfList(power)).toBe("power");
    expect(statOfList({ slug: "topic-superheroes", topicId: "superheroes" })).toBeNull();
    // Measured stats come from a cited source, so players don't rank them: NBA scoring, Pokémon attack.
    expect(lists.some((l) => l.slug === "stat-nba-scoring" || l.slug === "stat-pokemon-power")).toBe(false);
    for (const l of lists.filter((x) => x.kind === "stat")) {
      expect(statDefs(l.topicId!).find((d) => d.key === statOfList(l))).toMatchObject({ method: "editorial" });
    }
  });
});

describe("checking a player's list", () => {
  it("accepts typed and topic entries, taking topic names from the topic", () => {
    const r = checkRankList({ title: "Best capes", entries: [...typed(4), { topicId: "superheroes", entitySlug: "superman", name: "whatever" }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.entries[4]).toMatchObject({ key: "superheroes:superman", name: "Superman" });
    expect(r.data.entries[0]).toEqual({ key: "t:pick-1", name: "Pick 1" });
    expect(listText(r.data)).toEqual(["Best capes", "Pick 1", "Pick 2", "Pick 3", "Pick 4"]);
  });
  it("says what is wrong", () => {
    const errs = (x: unknown) => { const r = checkRankList(x); return r.ok ? "" : r.errors.join(" | "); };
    expect(errs({ title: "Ok list", entries: typed(4) })).toMatch(/between 5 and 50 entries \(you have 4\)/);
    expect(errs({ title: "Ok list", entries: typed(51) })).toMatch(/you have 51/);
    expect(errs({ title: "ab", entries: typed(5) })).toMatch(/at least 3 letters/);
    expect(errs({ title: "Ok list", entries: [...typed(5), { name: "pick 1" }] })).toMatch(/on the list twice/);
    expect(errs({ title: "Ok list", entries: [...typed(5), { topicId: "superheroes", entitySlug: "nobody-here" }] })).toMatch(/isn't in that topic/);
  });
  it("never throws on junk", () => {
    for (const junk of [null, 5, "x", [], { entries: "no" }, { entries: [null, 3, {}] }]) expect(checkRankList(junk).ok).toBe(false);
  });
});
