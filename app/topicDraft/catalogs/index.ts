import type { Item } from "../types";
import { onStatOverrides, type StatOverride } from "../statOverrideFeed";
import superheroesAll from "./superheroes.json";
import villainsRaw from "./villains.json";
import anime from "./anime.json";
import videogames from "./videogames.json";
import pokemon from "./pokemon.json";
import disney from "./disney.json";
import movies from "./movies.json";
import history from "./history.json";
import football from "./football.json";
import films from "./films.json";
import shows from "./shows.json";
import nba from "./nba.json";
import food from "./food.json";
import geography from "./geography.json";
import flags from "./flags.json";
import books from "./books.json";
import music from "./music.json";
import weapons from "./weapons.json";
import gadgets from "./gadgets.json";
import allies from "./allies.json";
import vehicles from "./vehicles.json";
import traps from "./traps.json";
import mythology from "./mythology.json";
import animals from "./animals.json";
import celebrities from "./celebrities.json";
import nfl from "./nfl.json";
import cartoons from "./cartoons.json";
import nbaTeams from "./nba-teams.json";
import nflTeams from "./nfl-teams.json";
import footballClubs from "./football-clubs.json";
import cartoonShows from "./cartoon-shows.json";
import animeSeries from "./anime-series.json";
import desserts from "./desserts.json";
import tvCharacters from "./tv-characters.json";
import superheroTitles from "./superhero-titles.json";

/** Stats every fictional character has. Pokémon carry four of them, straight from their base stats. */
export const STD_KEYS = ["power", "intellect", "speed", "durability", "combat"];

export type CatalogMeta = {
  id: string;
  title: string;
  blurb: string;
  statKeys: string[];
  /** "character" pools are draftable teams; "item" pools only feed Loadout slots. */
  kind: "character" | "item";
};

const dedupe = (...lists: Item[][]): Item[] => {
  const seen = new Set<string>();
  const out: Item[] = [];
  for (const l of lists) for (const i of l) if (!seen.has(i.id)) (seen.add(i.id), out.push(i));
  return out;
};

/** Which public image source suits each pool (none = initials avatar). Query format: "kind:name".
 * Athletes use "page" (exact Wikipedia title, no search): so many share a name that a search shows the wrong person. */
const IMAGE_KIND: Record<string, string> = {
  superheroes: "herowiki", villains: "herowiki", "heroes-villains": "herowiki", anime: "anilist", pokemon: "poke", videogames: "wiki", disney: "wiki", movies: "wiki", history: "wiki", football: "page", films: "wiki", shows: "wiki", nba: "page",
  food: "wiki", geography: "wiki", books: "wiki", music: "wiki", flags: "flag", mythology: "wiki", animals: "wiki", celebrities: "wiki",
  nfl: "page", cartoons: "wiki", "nba-teams": "wiki", "nfl-teams": "wiki", "football-clubs": "wiki", "cartoon-shows": "wiki", "anime-series": "wiki", desserts: "wiki", "tv-characters": "wiki", "superhero-titles": "wiki",
};

/** Attach an image lookup key to every item so pictures can be fetched lazily. A catalog row may carry its own `q`
 * (an exact Wikipedia title, or a flag code) when the name alone would find the wrong page. */
const withQuery = (list: Item[], pool: string): Item[] => {
  const kind = IMAGE_KIND[pool];
  return kind ? list.map((i) => ({ ...i, q: `${kind}:${i.q ?? i.name}` })) : list;
};

const all = withQuery(superheroesAll as Item[], "superheroes");
const villainsOnly = withQuery(villainsRaw as Item[], "villains");
const heroesOnly = all.filter((i) => !i.tags.includes("villain"));

const DATA: Record<string, Item[]> = {
  superheroes: heroesOnly,
  villains: dedupe(villainsOnly, all.filter((i) => i.tags.includes("villain"))),
  "heroes-villains": dedupe(all, villainsOnly),
  anime: withQuery(anime as Item[], "anime"),
  videogames: withQuery(videogames as Item[], "videogames"),
  pokemon: withQuery(pokemon as Item[], "pokemon"),
  disney: withQuery(disney as Item[], "disney"),
  movies: withQuery(movies as Item[], "movies"),
  history: withQuery(history as Item[], "history"),
  football: withQuery(football as Item[], "football"),
  films: withQuery(films as Item[], "films"),
  shows: withQuery(shows as Item[], "shows"),
  nba: withQuery(nba as Item[], "nba"),
  food: withQuery(food as Item[], "food"),
  geography: withQuery(geography as Item[], "geography"),
  flags: withQuery(flags as Item[], "flags"),
  books: withQuery(books as Item[], "books"),
  music: withQuery(music as Item[], "music"),
  mythology: withQuery(mythology as Item[], "mythology"),
  animals: withQuery(animals as Item[], "animals"),
  celebrities: withQuery(celebrities as Item[], "celebrities"),
  nfl: withQuery(nfl as Item[], "nfl"),
  cartoons: withQuery(cartoons as Item[], "cartoons"),
  "nba-teams": withQuery(nbaTeams as Item[], "nba-teams"),
  "nfl-teams": withQuery(nflTeams as Item[], "nfl-teams"),
  "football-clubs": withQuery(footballClubs as Item[], "football-clubs"),
  "cartoon-shows": withQuery(cartoonShows as Item[], "cartoon-shows"),
  "anime-series": withQuery(animeSeries as Item[], "anime-series"),
  desserts: withQuery(desserts as Item[], "desserts"),
  "tv-characters": withQuery(tvCharacters as Item[], "tv-characters"),
  "superhero-titles": withQuery(superheroTitles as Item[], "superhero-titles"),
  weapons: withQuery(weapons as Item[], "weapons"),
  gadgets: withQuery(gadgets as Item[], "gadgets"),
  allies: withQuery(allies as Item[], "allies"),
  vehicles: withQuery(vehicles as Item[], "vehicles"),
  traps: withQuery(traps as Item[], "traps"),
};

/** Every fictional character in one pool: heroes, villains, anime, games, Disney, movies and Pokémon. Each keeps its own picture source. */
export const FICTIONAL_MEMBERS = ["superheroes", "villains", "anime", "pokemon", "videogames", "disney", "movies"];
DATA.fictional = dedupe(...FICTIONAL_MEMBERS.map((id) => DATA[id]!));

const keysOf = (id: string) => Object.keys(DATA[id]![0]!.stats);

export const CATALOG_META: CatalogMeta[] = [
  { id: "fictional", title: "All Fictional Characters", blurb: "Heroes, villains, anime, games, Disney, movies and Pokémon in one pool.", statKeys: STD_KEYS, kind: "character" },
  { id: "superheroes", title: "Superheroes", blurb: "Marvel, DC and indie heroes.", statKeys: STD_KEYS, kind: "character" },
  { id: "villains", title: "Villains", blurb: "The deadliest rogues gallery.", statKeys: STD_KEYS, kind: "character" },
  { id: "heroes-villains", title: "Heroes & Villains", blurb: "One big pool, both sides.", statKeys: STD_KEYS, kind: "character" },
  { id: "anime", title: "Anime", blurb: "Fighters, rivals and sidekicks.", statKeys: STD_KEYS, kind: "character" },
  { id: "videogames", title: "Video Game Icons", blurb: "Mascots, heroes and bosses.", statKeys: STD_KEYS, kind: "character" },
  { id: "pokemon", title: "Pokémon", blurb: "Build a team of six.", statKeys: keysOf("pokemon"), kind: "character" },
  { id: "disney", title: "Disney & Pixar", blurb: "Magic, heart and a few villains.", statKeys: STD_KEYS, kind: "character" },
  { id: "movies", title: "Movie Icons", blurb: "Action stars to monsters.", statKeys: STD_KEYS, kind: "character" },
  { id: "history", title: "Historical Figures", blurb: "Leaders, geniuses and icons.", statKeys: keysOf("history"), kind: "character" },
  { id: "football", title: "International Football", blurb: "World Cup legends and today\u2019s stars.", statKeys: keysOf("football"), kind: "character" },
  { id: "films", title: "Films", blurb: "Classics, blockbusters and cult hits.", statKeys: keysOf("films"), kind: "character" },
  { id: "shows", title: "TV Shows", blurb: "Binge-worthy series, all genres.", statKeys: keysOf("shows"), kind: "character" },
  { id: "nba", title: "NBA", blurb: "All-time greats with real heights, teams and best seasons.", statKeys: keysOf("nba"), kind: "character" },
  { id: "food", title: "Food", blurb: "Dishes from every kitchen in the world.", statKeys: keysOf("food"), kind: "character" },
  { id: "geography", title: "Geography", blurb: "Countries, from superpowers to island hideaways.", statKeys: keysOf("geography"), kind: "character" },
  { id: "flags", title: "Flags", blurb: "The world\u2019s flags, judged on design.", statKeys: keysOf("flags"), kind: "character" },
  { id: "books", title: "Books", blurb: "Classics, page-turners and epic series.", statKeys: keysOf("books"), kind: "character" },
  { id: "music", title: "Music", blurb: "Legends, bands and today\u2019s hitmakers.", statKeys: keysOf("music"), kind: "character" },
  { id: "mythology", title: "Mythology", blurb: "Gods, heroes and monsters from myths around the world.", statKeys: STD_KEYS, kind: "character" },
  { id: "animals", title: "Animals", blurb: "Predators, giants and the toughest little creatures alive.", statKeys: STD_KEYS, kind: "character" },
  { id: "celebrities", title: "Celebrities", blurb: "Music, film, TV and sport\u2019s biggest names.", statKeys: keysOf("celebrities"), kind: "character" },
  { id: "nfl", title: "NFL", blurb: "Gridiron greats by position, with real teams, colleges and eras.", statKeys: keysOf("nfl"), kind: "character" },
  { id: "nba-teams", title: "NBA Teams", blurb: "All 30 franchises, from dynasties to rebuilds.", statKeys: keysOf("nba-teams"), kind: "character" },
  { id: "nfl-teams", title: "NFL Teams", blurb: "All 32 franchises, from the Packers to the Texans.", statKeys: keysOf("nfl-teams"), kind: "character" },
  { id: "football-clubs", title: "Football Clubs", blurb: "Europe\u2019s giants and the world\u2019s best-loved clubs.", statKeys: keysOf("football-clubs"), kind: "character" },
  { id: "cartoons", title: "Cartoons", blurb: "Cartoon characters old and new, from Looney Tunes to Rick and Morty.", statKeys: STD_KEYS, kind: "character" },
  { id: "cartoon-shows", title: "Cartoon Shows", blurb: "Animated series, from Saturday mornings to prime time.", statKeys: keysOf("cartoon-shows"), kind: "character" },
  { id: "anime-series", title: "Anime Series", blurb: "The shows themselves: shōnen hits, classics and slice of life.", statKeys: keysOf("anime-series"), kind: "character" },
  { id: "tv-characters", title: "TV Characters", blurb: "Leads, villains and fan favourites from the biggest TV series.", statKeys: STD_KEYS, kind: "character" },
  { id: "superhero-titles", title: "Superhero Films & Shows", blurb: "Marvel, DC and the rest, on the big and small screen.", statKeys: keysOf("superhero-titles"), kind: "character" },
  { id: "desserts", title: "Desserts", blurb: "Cakes, pastries, ices and sweets from around the world.", statKeys: keysOf("desserts"), kind: "character" },
  { id: "weapons", title: "Weapons", blurb: "Blades, blasters and artifacts.", statKeys: keysOf("weapons"), kind: "item" },
  { id: "gadgets", title: "Gadgets", blurb: "Tech and gear.", statKeys: keysOf("gadgets"), kind: "item" },
  { id: "allies", title: "Allies & Sidekicks", blurb: "Villain help and loyal partners.", statKeys: keysOf("allies"), kind: "item" },
  { id: "vehicles", title: "Vehicles", blurb: "Ground, air, sea and space.", statKeys: keysOf("vehicles"), kind: "item" },
  { id: "traps", title: "Traps & Locations", blurb: "Home-turf advantages.", statKeys: keysOf("traps"), kind: "item" },
];

export const CATALOG_IDS = CATALOG_META.map((m) => m.id);
export const CHARACTER_POOLS = CATALOG_META.filter((m) => m.kind === "character");

export const catalogMeta = (id: string) => CATALOG_META.find((m) => m.id === id);

export function getCatalog(id: string): Item[] {
  return DATA[id] ?? [];
}

export function universesOf(id: string): string[] {
  return [...new Set(getCatalog(id).map((i) => i.universe))].sort();
}

// Stat changes an admin approved on the stat tuning page. The catalogs ship with their numbers; an approved change
// replaces one number on one thing, in place, so every pool that holds the thing (Superheroes, All Fictional…) sees it.
/** The shipped number of each thing we changed, so a change can be put back. Keyed `topic|item|stat`. */
const shipped = new Map<string, { topicId: string; itemId: string; stat: string; value: number }>();
const k = (topicId: string, itemId: string, stat: string) => `${topicId}|${itemId}|${stat}`;
const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));
const itemOf = (topicId: string, itemId: string) => getCatalog(topicId).find((i) => i.id === itemId);

/** Make the catalogs show exactly these changes: earlier ones not in the list go back to their shipped number. */
export function applyStatOverrides(list: StatOverride[]) {
  for (const s of shipped.values()) { const it = itemOf(s.topicId, s.itemId); if (it) it.stats[s.stat] = s.value; }
  shipped.clear();
  for (const o of list) {
    const it = itemOf(o.topicId, o.itemId);
    if (!it || typeof it.stats[o.stat] !== "number" || !Number.isFinite(o.value)) continue;
    const key = k(o.topicId, o.itemId, o.stat);
    if (!shipped.has(key)) shipped.set(key, { topicId: o.topicId, itemId: o.itemId, stat: o.stat, value: it.stats[o.stat]! });
    it.stats[o.stat] = clamp(o.value);
  }
}

/** The number a thing shipped with, before any approved change. */
export const baseStat = (topicId: string, itemId: string, stat: string): number | null =>
  shipped.get(k(topicId, itemId, stat))?.value ?? itemOf(topicId, itemId)?.stats[stat] ?? null;

onStatOverrides(applyStatOverrides);
