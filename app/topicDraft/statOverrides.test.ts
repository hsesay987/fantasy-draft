import { afterEach, describe, expect, it } from "vitest";
import { getCatalog } from "./catalogs";
import { applyStatOverrides, baseStat, checkOverride } from "./statOverrides";

const batman = () => getCatalog("superheroes").find((i) => i.id === "batman")!;

describe("admin-approved stat changes", () => {
  afterEach(() => applyStatOverrides([]));

  it("changes a stat everywhere the thing appears, and puts it back when the change is gone", () => {
    expect(batman().stats.power).toBe(30);
    applyStatOverrides([{ topicId: "superheroes", itemId: "batman", stat: "power", value: 55 }]);
    expect(batman().stats.power).toBe(55);
    expect(getCatalog("fictional").find((i) => i.id === "batman")!.stats.power).toBe(55);
    expect(baseStat("superheroes", "batman", "power")).toBe(30);
    applyStatOverrides([]);
    expect(batman().stats.power).toBe(30);
  });

  it("ignores changes for things or stats that don't exist, and keeps values in 0 to 100", () => {
    applyStatOverrides([
      { topicId: "superheroes", itemId: "nobody", stat: "power", value: 50 },
      { topicId: "superheroes", itemId: "batman", stat: "charm", value: 50 },
      { topicId: "superheroes", itemId: "batman", stat: "speed", value: 400 },
    ]);
    expect(batman().stats).not.toHaveProperty("charm");
    expect(batman().stats.speed).toBe(100);
  });

  it("only takes stats that have a stat ranking: opinion stats, never measured ones", () => {
    expect(checkOverride("superheroes", "batman", "power", 55)).toEqual({ ok: true, value: 55 });
    expect(checkOverride("superheroes", "batman", "power", 55.6)).toEqual({ ok: true, value: 56 });
    expect(checkOverride("nba", "lebron-james", "scoring", 90)).toMatchObject({ ok: false });
    expect(checkOverride("superheroes", "nobody", "power", 50)).toMatchObject({ ok: false });
    expect(checkOverride("superheroes", "batman", "power", -1)).toMatchObject({ ok: false });
    expect(checkOverride("superheroes", "batman", "power", "x")).toMatchObject({ ok: false });
  });
});
