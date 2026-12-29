import { describe, expect, it } from "vitest";
import { ACCEPTED, DAILY, ENDS, PUZZLE } from "./words";

const accepted = new Set(ACCEPTED.split(" ")), puzzle = new Set(PUZZLE.split(" "));
const BLOCKED = "fuck shit cunt twat cock dick tits slut dyke fags spic spik kike gook coon jism jizz cums porn homo paki wank chav mick spaz poof japs wops wogs yids dago gyps jews nazi rape piss smut turd arse pube boob dong clit milf perv shat frig gimp".split(" ");

describe("Letter Swap words", () => {
  it("are plain four-letter words, with puzzle words inside the accepted ones", () => {
    for (const w of accepted) expect(w).toMatch(/^[a-z]{4}$/);
    for (const w of puzzle) expect(accepted.has(w), w).toBe(true);
    for (const w of ENDS.split(" ")) expect(puzzle.has(w), w).toBe(true);
  });

  it("leave out slurs and swears", () => {
    for (const w of BLOCKED) expect(accepted.has(w), w).toBe(false);
  });

  it("give at least a year of days, starting cold to warm, with no pair twice and no end word too often", () => {
    expect(DAILY[0]).toEqual(["cold", "warm"]);
    expect(DAILY.length).toBeGreaterThanOrEqual(365);
    expect(new Set(DAILY.map((p) => [...p].sort().join("-"))).size).toBe(DAILY.length);
    const uses = new Map<string, number>();
    for (const w of DAILY.flat()) uses.set(w, (uses.get(w) ?? 0) + 1);
    expect(Math.max(...uses.values())).toBeLessThanOrEqual(3);
  });
});
