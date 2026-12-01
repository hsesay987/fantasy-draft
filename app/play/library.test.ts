import { describe, expect, it } from "vitest";
import { landingFor, landingGames } from "../games/landing";
import { LIBRARY, gamesOf, libraryGame } from "./library";

describe("game library", () => {
  it("gives every game its own id", () => {
    const ids = LIBRARY.map((g) => g.id);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it("keeps solo Top Rung and the room game apart, the room one for 2 or more players", () => {
    expect(libraryGame("toprung-solo")).toMatchObject({ kind: "quiz", href: "/toprung", daily: "toprung" });
    const party = gamesOf("party").find((g) => g.id === "toprung");
    expect(party).toMatchObject({ title: "Top Rung", href: "/online", players: "2 to 12 players" });
    expect(party!.daily).toBeUndefined();
  });

  it("one Top Rung landing covers both, solo first, with the room game as its party mode", () => {
    const l = landingFor("toprung")!;
    expect(landingFor("toprung-solo")).toBe(l);
    expect(landingGames(l).map((g) => [g.id, g.kind])).toEqual([["toprung-solo", "quiz"], ["toprung", "party"]]);
  });

  it("lists Mind Link as a room game for 2 or more players", () => {
    const party = gamesOf("party").find((g) => g.id === "mindlink");
    expect(party).toMatchObject({ title: "Mind Link", href: "/online", players: "2 to 12 players" });
    expect(party!.daily).toBeUndefined();
  });
});
