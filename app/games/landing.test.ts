import { describe, expect, it } from "vitest";
import { LIBRARY } from "../play/library";
import { THEMES } from "./theme";
import { LANDINGS, landingFor, landingGames } from "./landing";

describe("game landing pages", () => {
  it("every library game has a page of its own", () => {
    expect(LIBRARY.filter((g) => !landingFor(g.id)).map((g) => g.id)).toEqual([]);
  });
  it("slugs are unique and every id exists", () => {
    const slugs = LANDINGS.map((l) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const l of LANDINGS) expect(landingGames(l).length).toBe(l.ids.length);
  });
  it("titles and descriptions fit a search result", () => {
    for (const l of LANDINGS) {
      expect(`${l.seoTitle} | TopPic`.length, l.slug).toBeLessThanOrEqual(70);
      expect(l.description.length, l.slug).toBeLessThanOrEqual(160);
    }
  });
  it("every game page has its own theme", () => {
    expect(LANDINGS.filter((l) => !THEMES[l.slug]).map((l) => l.slug)).toEqual([]);
  });
});
