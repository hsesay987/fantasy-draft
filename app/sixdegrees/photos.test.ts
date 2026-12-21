import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveImage } from "../lib/characterImages";
import film from "../topicDraft/chain/data/film.json";
import nba from "../topicDraft/chain/data/nba.json";
import nfl from "../topicDraft/chain/data/nfl.json";
import soccer from "../topicDraft/chain/data/soccer.json";
import tv from "../topicDraft/chain/data/tv.json";
import { PAGE, photoOf } from "./photos";

afterEach(() => vi.unstubAllGlobals());

describe("Six Degrees photos", () => {
  it("asks for the exact page, with the right one for a shared name", () => {
    expect(photoOf("LeBron James")).toBe("page:LeBron James");
    expect(photoOf("Eddie Jones")).toBe("page:Eddie Jones (basketball)");
    expect(photoOf("constructor")).toBe("page:constructor");
    expect(photoOf("Chris Evans")).toBe("page:Chris Evans (actor)");
    const names = new Set([nba, film, nfl, soccer, tv].flatMap((f) => (f.people as [string, string, number, number][]).map((p) => p[1])));
    for (const n of Object.keys(PAGE)) expect(names.has(n), n).toBe(true);
  });
  it("never shows two people with one name in puzzles, since a name has one page", () => {
    const seen = new Map<string, string>(); // one actor may be in both Film and TV
    for (const f of [nba, film, nfl, soccer, tv]) {
      const name = new Map((f.people as [string, string, number, number][]).map((p) => [p[0], p[1]]));
      for (const id of new Set([...f.daily, ...f.practice].flat())) {
        const n = name.get(id)!;
        expect(seen.get(n) ?? id, n).toBe(id);
        seen.set(n, id);
      }
    }
  });
  it("shows nobody rather than the top search hit when the page has no photo", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ query: { pages: { 1: { title: "Lou Hudson" } } } })));
    vi.stubGlobal("fetch", fetch);
    await expect(resolveImage(photoOf("Lou Hudson"))).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
