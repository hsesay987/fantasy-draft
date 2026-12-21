import { afterEach, describe, expect, it, vi } from "vitest";
import { CATALOG_IDS, getCatalog } from "../topicDraft/catalogs";
import { PAGE, shownPhotos } from "../sixdegrees/photos";
import film from "../topicDraft/chain/data/film.json";
import nba from "../topicDraft/chain/data/nba.json";
import nfl from "../topicDraft/chain/data/nfl.json";
import soccer from "../topicDraft/chain/data/soccer.json";
import tv from "../topicDraft/chain/data/tv.json";
import type { ChainFile } from "../topicDraft/chain/rules";
import PRESOLVED from "./characterImages.json";
import { cachedImage, fetchCharacterImage, resolveImage } from "./characterImages";

const STATIC = PRESOLVED as Record<string, string>;
const chainPhotos = [nba, film, nfl, soccer, tv].flatMap((f) => shownPhotos(f as unknown as ChainFile));
const queries = new Set([...CATALOG_IDS.flatMap((id) => getCatalog(id).map((i) => i.q).filter(Boolean)), ...chainPhotos]);

describe("presolved character pictures", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("comes straight from the map, without a network call", async () => {
    const [q, url] = Object.entries(STATIC)[0]!;
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(cachedImage(q)).toBe(url);
    await expect(fetchCharacterImage(q)).resolves.toBe(url);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("only holds https URLs for queries a catalog still uses", () => {
    for (const [q, url] of Object.entries(STATIC)) {
      expect(queries.has(q), q).toBe(true);
      expect(url, q).toMatch(/^https:\/\//);
    }
  });

  it("covers most catalog pictures", () => {
    // Teams and TV shows lead their Wikipedia pages with a crest, logo or title card, which the picker skips on purpose
    // (usableThumb), so most of them have no picture to presolve; they are left out of this count.
    const LOGO_LED = new Set(["shows", "cartoon-shows", "nba-teams", "nfl-teams", "football-clubs"]);
    const pictured = new Set(CATALOG_IDS.filter((id) => !LOGO_LED.has(id)).flatMap((id) => getCatalog(id).map((i) => i.q).filter(Boolean)));
    expect([...pictured].filter((q) => STATIC[q!]).length / pictured.size).toBeGreaterThan(0.9);
  });

  it("covers the players Six Degrees shows", () => {
    expect(chainPhotos.filter((q) => STATIC[q]).length / chainPhotos.length).toBeGreaterThan(0.95);
  });

  it("falls back to Wikipedia for heroes the hero dataset lacks", () => {
    for (const id of ["superheroes", "villains", "heroes-villains"]) expect(getCatalog(id).every((i) => i.q?.startsWith("herowiki:")), id).toBe(true);
  });

  it("pins Goku, Batman and the other names the searches got wrong to exact ids", () => {
    const pinned = Object.fromEntries(CATALOG_IDS.flatMap((id) => getCatalog(id)).map((i) => [i.name, i.q]));
    expect(pinned["Goku"]).toBe("anilist:#246");
    expect(pinned["Batman"]).toBe("herowiki:#70"); // Bruce Wayne, not Terry McGinnis
    expect(pinned["Captain Marvel"]).toBe("herowiki:#157"); // Carol Danvers, not Billy Batson
  });

  it("looks athletes up by exact page, never by a search that can find a namesake", () => {
    for (const id of ["nba", "nfl", "football"]) expect(getCatalog(id).every((i) => i.q?.startsWith("page:")), id).toBe(true);
    const q = (pool: string, name: string) => getCatalog(pool).find((i) => i.name === name)?.q;
    const players = Object.entries(PAGE).filter(([, page]) => page.includes("(basketball")); // the rest are other topics'
    expect(players.length).toBeGreaterThan(10);
    for (const [name, page] of players) expect(q("nba", name), name).toBe(`page:${page}`);
    expect(q("football", "Xavi")).toBe("page:Xavi (footballer, born 1980)");
    expect(q("football", "Luis Suárez")).toBe("page:Luis Suárez (Uruguayan footballer)");
    expect(STATIC["page:Eddie Jones (basketball)"]).not.toContain("Rugby");
  });
});

describe("exact ids", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks AniList for that one character instead of searching", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: { Character: { image: { large: "https://a/goku.png" } } } })));
    vi.stubGlobal("fetch", fetch);
    await expect(resolveImage("anilist:#246")).resolves.toBe("https://a/goku.png");
    const body = JSON.parse((fetch.mock.calls[0] as any)[1].body);
    expect(body.variables).toEqual({ id: 246 });
    expect(body.query).toContain("Character(id:$id)");
  });

  it("picks the hero by id among same-named heroes, and never searches Wikipedia for an id", async () => {
    const heroes = [
      { id: 69, name: "Batman", images: { md: "https://h/69.jpg" } },
      { id: 70, name: "Batman", images: { md: "https://h/70.jpg" } },
    ];
    const fetch = vi.fn(async () => new Response(JSON.stringify(heroes)));
    vi.stubGlobal("fetch", fetch);
    await expect(resolveImage("herowiki:#70")).resolves.toBe("https://h/70.jpg");
    await expect(resolveImage("herowiki:#999")).resolves.toBeNull();
    expect(fetch.mock.calls.every((c: any) => !String(c[0]).includes("wikipedia"))).toBe(true);
  });
});
