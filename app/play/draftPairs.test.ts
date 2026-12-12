import { describe, it, expect } from "vitest";
import { DEEP_SHOW, DRAFT_PAIRS, deepShows, pairFor, showLabel } from "./draftPairs";
import { getCatalog } from "../topicDraft/catalogs";

describe("characters or shows", () => {
  it("pairs each character topic with its shows topic, both ways", () => {
    expect(pairFor("cartoons")).toEqual({ side: "characters", other: "cartoon-shows", pair: DRAFT_PAIRS[0] });
    expect(pairFor("cartoon-shows")?.other).toBe("cartoons");
    expect(pairFor("films")?.other).toBe("movies");
    expect(pairFor("shows")?.other).toBe("tv-characters");
    expect(pairFor("superheroes")?.other).toBe("superhero-titles");
    expect(pairFor("anime-series")?.side).toBe("shows");
    expect(pairFor("pokemon")).toBeNull();
  });

  it("every paired topic has a catalog to draft from", () => {
    for (const p of DRAFT_PAIRS) {
      expect(getCatalog(p.characters).length).toBeGreaterThan(20);
      expect(getCatalog(p.shows).length).toBeGreaterThan(20);
    }
  });

  it("names the show key the way each topic files its items", () => {
    expect(showLabel("cartoons")).toBe("Show");
    expect(showLabel("superheroes")).toBe("Universe");
    expect(showLabel("films")).toBe("Genre");
  });

  it("offers single-show drafts for anime and cartoons, only for shows deep enough to draft", () => {
    for (const pool of ["anime", "cartoons"]) {
      const shows = deepShows(pool);
      expect(shows.length).toBeGreaterThanOrEqual(6);
      for (const show of shows) expect(getCatalog(pool).filter((i) => i.universe === show).length).toBeGreaterThanOrEqual(DEEP_SHOW);
    }
    expect(deepShows("anime")).toEqual(expect.arrayContaining(["Naruto", "One Piece", "Dragon Ball", "Jujutsu Kaisen"]));
    expect(deepShows("cartoons")).toEqual(expect.arrayContaining(["The Simpsons", "SpongeBob SquarePants", "Avatar: The Last Airbender"]));
    expect(deepShows("nba")).toEqual([]);
    expect(deepShows("pokemon")).toEqual([]);
  });
});
