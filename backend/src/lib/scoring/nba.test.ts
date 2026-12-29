import { describe, expect, it } from "vitest";
import { averageSeasons, scoreNbaPlayer } from "./nba";

const fit = { position: "SG" as const, heightInches: 78, teamHeights: [], teamShooters: 0, teamPositions: [], teamUsage: [] };
const early = { season: 1948, team: "FTW", ppg: 0, apg: 0, rpg: 0, spg: null, bpg: null, tsPct: null };
const later = { season: 1950, team: "FTW", ppg: 4, apg: 2, rpg: 1, spg: 1, bpg: 0.5, tsPct: 0.4 };

describe("averageSeasons", () => {
  it("averages stats the first season is missing", () => {
    expect(averageSeasons([early, later])).toMatchObject({ ppg: 2, apg: 1, rpg: 0.5, spg: 0.5, bpg: 0.25, tsPct: 0.2 });
  });
  it("gives the same line whichever season comes first", () => {
    expect(averageSeasons([early, later])).toEqual(averageSeasons([later, early]));
  });
  it("leaves out a stat no season has", () => {
    expect(averageSeasons([early])).not.toHaveProperty("spg");
  });
});

describe("scoreNbaPlayer", () => {
  it("gives a number when steals and blocks were never recorded", () => {
    const line = averageSeasons([early, { ...later, spg: null, bpg: null }]);
    const score = scoreNbaPlayer(line, "SG", {}, fit);
    expect(score).toBeGreaterThan(0);
    expect(score).toBe(scoreNbaPlayer({ ...line, spg: 0, bpg: 0 }, "SG", {}, fit));
  });
});
