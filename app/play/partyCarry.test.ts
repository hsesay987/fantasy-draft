import { describe, expect, it } from "vitest";
import { carryOver } from "./partyCarry";
import { DEFAULT_OPTS, type GameSetup } from "./types";

const seats = ["Ann", "Bob", "Cy", "Di"];
const last = (format: GameSetup["format"], opts: Partial<GameSetup["opts"]>) => ({ format, opts: { ...DEFAULT_OPTS, ...opts } });

describe("carryOver", () => {
  it("opens on nothing carried when there was no last game", () => {
    const c = carryOver("partytrivia", null, seats);
    expect(c).toMatchObject({ drinking: false, showVotes: true, teams: 0, teamMap: {}, answer: "phones", elimination: false });
    expect(c.length).toBeUndefined();
  });

  it("carries drinking, show votes, teams, buzz and elimination into a different game", () => {
    const teamMap = { Ann: 0, Bob: 1, Cy: 0, Di: 1 };
    const c = carryOver("vowelparty", last("partytrivia", { drinking: true, showVotes: false, teams: 2, teamMap, answer: "buzz", elimination: true, teamSize: 15 }), seats);
    expect(c).toMatchObject({ drinking: true, showVotes: false, teams: 2, teamMap, answer: "buzz", elimination: true });
    expect(c.length).toBeUndefined(); // a length means different things in different games
  });

  it("keeps buzz, teams and elimination only where the next game has them", () => {
    const c = carryOver("imposter", last("partytrivia", { teams: 2, teamMap: { Ann: 0, Bob: 1, Cy: 0, Di: 1 }, answer: "buzz", elimination: true }), seats);
    expect(c.answer).toBe("phones");
    expect(c.elimination).toBe(false);
    expect(c.teams).toBe(2);
    expect(carryOver("dodge", last("partytrivia", { teams: 2, teamMap: { Ann: 0, Bob: 1, Cy: 0, Di: 1 } }), seats).teams).toBe(0);
  });

  it("rebuilds teams on the seats now in the room", () => {
    const c = carryOver("pecking", last("partytrivia", { teams: 2, teamMap: { Ann: 0, Bob: 1, Gone: 0, Cy: 0 } }), [...seats]);
    expect(Object.keys(c.teamMap).sort()).toEqual(seats);
    expect(c.teamMap.Gone).toBeUndefined();
    expect(c.teams).toBe(2);
  });

  it("drops teams when too few players are left for them", () => {
    expect(carryOver("partytrivia", last("partytrivia", { teams: 2, teamMap: { Ann: 0, Bob: 1 } }), ["Ann", "Bob"]).teams).toBe(0);
  });

  it("carries the same game's own settings when it is played again", () => {
    const c = carryOver("sayless", last("sayless", { saylessRounds: 4, saylessWords: 5, saylessSlack: 10, saylessGuard: true }), seats);
    expect(c).toMatchObject({ saylessRounds: 4, saylessWords: 5, saylessSlack: 10, saylessGuard: true });
    expect(carryOver("partytrivia", last("partytrivia", { teamSize: 15 }), seats).length).toBe(15);
    expect(carryOver("pecking", last("pecking", { peckMode: "rank" }), seats).peckMode).toBe("rank");
    expect(carryOver("imposter", last("imposter", { ending: "vote", imposterGets: "decoy" }), seats)).toMatchObject({ ending: "vote", imposterGets: "decoy" });
    expect(carryOver("npat", last("npat", { npatRounds: 5, npatSeconds: 90, npatHard: true, npatStop: true }), seats)).toMatchObject({ npatRounds: 5, npatSeconds: 90, npatHard: true, npatStop: true });
  });

  it("shares the vowel settings between Vowel Play and Vowel Party", () => {
    expect(carryOver("vowelparty", last("vowelplay", { vowelMode: "duel", vowelAnswer: "type" }), seats)).toMatchObject({ vowelMode: "duel", vowelAnswer: "type" });
  });

  it("ignores a saved value that is out of range", () => {
    expect(carryOver("partytrivia", last("partytrivia", { teamSize: 999 }), seats).length).toBeUndefined();
    expect(carryOver("sayless", last("sayless", { saylessRounds: 0 }), seats).saylessRounds).toBeUndefined();
  });
});
