import { describe, expect, it } from "vitest";
import { DAILY_ENTRIES, DAILY_LIBRARY_IDS, featuredDaily } from "./dailyGames";
import { DAILY_GAMES } from "./daily";
import { LIBRARY } from "../play/library";

describe("daily registry", () => {
  it("lists every game that has a daily", () => {
    for (const g of DAILY_GAMES) expect(DAILY_ENTRIES.some((e) => e.id === g), g).toBe(true);
    for (const id of DAILY_LIBRARY_IDS) expect(DAILY_ENTRIES.some((e) => e.id === id || e.libraryId === id), id).toBe(true);
    expect(DAILY_ENTRIES.map((e) => e.id)).toEqual(expect.arrayContaining(["pinpoint", "commonthread"]));
    for (const e of DAILY_ENTRIES) if (e.libraryId) expect(LIBRARY.some((g) => g.id === e.libraryId), e.libraryId).toBe(true);
  });

  it("features a different daily on consecutive days", () => {
    expect(featuredDaily("2026-12-04").id).not.toBe(featuredDaily("2026-12-05").id);
  });
});
