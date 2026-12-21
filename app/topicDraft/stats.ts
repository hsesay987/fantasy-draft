// One place that says what every stat is, how it reads in a sentence, and where its numbers come from.
// "measured" stats are computed by scripts/buildStats.mjs from the cited source; "editorial" stats are rubric
// estimates, shown as such, that players can correct by voting (see the EntityStatVote table).
import provenance from "./catalogs/provenance.json";

export type SourceId =
  | "bbref" | "nflverse" | "pokeapi" | "worldbank" | "unesco" | "wikidata" | "wikipedia-pageviews" | "pantheon" | "superhero-api" | "editorial";

export type Source = { id: SourceId; name: string; url: string; licence: string };

export const SOURCES: Record<SourceId, Source> = {
  bbref: { id: "bbref", name: "Basketball-Reference season tables", url: "https://www.basketball-reference.com", licence: "Published statistics" },
  nflverse: { id: "nflverse", name: "nflverse rosters", url: "https://github.com/nflverse/nflverse-data", licence: "CC BY 4.0" },
  pokeapi: { id: "pokeapi", name: "PokéAPI", url: "https://pokeapi.co", licence: "Open data" },
  worldbank: { id: "worldbank", name: "World Bank Open Data", url: "https://data.worldbank.org", licence: "CC BY 4.0" },
  unesco: { id: "unesco", name: "UNESCO World Heritage List", url: "https://whc.unesco.org/en/list/", licence: "Open data" },
  wikidata: { id: "wikidata", name: "Wikidata", url: "https://www.wikidata.org", licence: "CC0" },
  "wikipedia-pageviews": { id: "wikipedia-pageviews", name: "Wikipedia pageviews", url: "https://pageviews.wmcloud.org", licence: "CC0" },
  pantheon: { id: "pantheon", name: "Pantheon Historical Popularity Index", url: "https://pantheon.world", licence: "CC BY-SA 4.0" },
  "superhero-api": { id: "superhero-api", name: "Superhero API", url: "https://akabab.github.io/superhero-api/", licence: "Community data" },
  editorial: { id: "editorial", name: "TopPic editorial rubric", url: "", licence: "" },
};

export type StatDef = {
  key: string;
  /** Noun, lower case: "raw power". */
  label: string;
  /** How the best item is described: "Strongest". */
  best: string;
  /** Three-letter code for tight cards. */
  code: string;
  method: "measured" | "editorial";
  source: SourceId;
  /** One line a player can read: what the number means. */
  basis: string;
};

const d = (key: string, label: string, best: string, code: string, method: StatDef["method"], source: SourceId, basis: string): StatDef => ({ key, label, best, code, method, source, basis });
const E = "editorial" as const;
const M = "measured" as const;

/** Stat families. A topic belongs to exactly one (see FAMILY_OF). */
export const STAT_FAMILIES: Record<string, StatDef[]> = {
  // Fictional characters. "Teamwork" was dropped: nothing public measures it and it overlapped with squad synergy.
  characters: [
    d("power", "raw power", "Strongest", "PWR", E, "superhero-api", "Strength and abilities, tiered on one rubric and checked against the Superhero API."),
    d("intellect", "brains", "Smartest", "INT", E, "superhero-api", "Intelligence, tiered on one rubric and checked against the Superhero API."),
    d("speed", "speed", "Fastest", "SPD", E, "superhero-api", "Movement and reaction speed."),
    d("durability", "toughness", "Toughest", "DUR", E, "superhero-api", "How much punishment they can take."),
    d("combat", "fighting skill", "Best fighter", "CMB", E, "superhero-api", "Skill in a fight, apart from raw power."),
  ],
  // Pokémon use their real base stats, so there is no "brains" number to invent.
  pokemon: [
    d("power", "attack", "Hardest hitter", "ATK", M, "pokeapi", "The higher of Attack and Special Attack."),
    d("speed", "speed", "Fastest", "SPD", M, "pokeapi", "Base Speed."),
    d("durability", "bulk", "Toughest", "DUR", M, "pokeapi", "Average of HP, Defense and Special Defense."),
    d("combat", "overall strength", "Strongest overall", "BST", M, "pokeapi", "Base stat total."),
  ],
  basketball: [
    d("scoring", "scoring", "Top scorer", "SCO", M, "bbref", "Points a game in their five best scoring seasons, against that era's leaders."),
    d("playmaking", "playmaking", "Best playmaker", "PLY", M, "bbref", "Assists a game in their five best passing seasons, against that era's leaders."),
    d("rebounding", "rebounding", "Best rebounder", "REB", M, "bbref", "Rebounds a game in their five best seasons, against that era's leaders."),
    d("defense", "defense", "Best defender", "DEF", M, "bbref", "Defensive win shares, All-Defense teams and Defensive Player of the Year votes."),
    d("shooting", "shooting", "Best shooter", "SHT", M, "bbref", "Free throws, threes made and efficiency against the league average."),
    d("impact", "impact", "Biggest impact", "IMP", M, "bbref", "Win shares per 48 minutes, MVP votes and All-NBA teams."),
  ],
  football: [
    d("pace", "pace", "Fastest", "PAC", E, "editorial", "Speed on and off the ball."),
    d("shooting", "shooting", "Best finisher", "SHO", E, "editorial", "Finishing and shot power."),
    d("passing", "passing", "Best passer", "PAS", E, "editorial", "Vision and distribution."),
    d("dribbling", "dribbling", "Best dribbler", "DRI", E, "editorial", "Close control and balance."),
    d("defending", "defending", "Best defender", "DEF", E, "editorial", "Tackling, marking and positioning."),
    d("physical", "physicality", "Strongest", "PHY", E, "editorial", "Strength and stamina."),
  ],
  films: [
    d("critics", "critical acclaim", "Critics' favourite", "CRT", M, "wikidata", "Rotten Tomatoes Tomatometer and Metacritic score."),
    d("audience", "audience score", "Crowd favourite", "AUD", M, "wikidata", "IMDb and Letterboxd ratings."),
    d("boxOffice", "box office", "Biggest earner", "BOX", M, "wikidata", "Worldwide box office in US dollars, not adjusted for inflation."),
    d("impact", "cultural reach", "Biggest impact", "IMP", M, "wikidata", "Wikipedia language editions, lifted by major awards."),
    d("visuals", "visuals", "Best visuals", "VIS", E, "editorial", "How it looks and sounds on a big screen."),
    d("rewatch", "rewatch value", "Most rewatchable", "RWT", E, "editorial", "How well it holds up on a repeat viewing."),
  ],
  shows: [
    d("critics", "critical acclaim", "Critics' favourite", "CRT", E, "wikidata", "Review scores where Wikidata has them, otherwise an editorial estimate."),
    d("audience", "audience score", "Crowd favourite", "AUD", E, "wikidata", "Viewer ratings where Wikidata has them, otherwise an editorial estimate."),
    d("longevity", "length of run", "Longest run", "RUN", M, "wikidata", "Number of episodes."),
    d("impact", "cultural reach", "Biggest impact", "IMP", M, "wikidata", "Wikipedia language editions, lifted by major awards."),
    d("visuals", "visuals", "Best visuals", "VIS", E, "editorial", "Production, effects and cinematography."),
    d("rewatch", "rewatch value", "Most rewatchable", "RWT", E, "editorial", "How well it holds up on a repeat viewing."),
  ],
  food: [
    d("taste", "taste", "Tastiest", "TST", E, "editorial", "Depth and balance of flavour."),
    d("comfort", "comfort", "Most comforting", "CMF", E, "editorial", "Warm, filling, familiar."),
    d("health", "healthiness", "Healthiest", "HLT", E, "editorial", "How it sits in a balanced diet."),
    d("spice", "heat", "Spiciest", "SPC", E, "editorial", "Chilli heat as usually served."),
    d("presentation", "presentation", "Best looking", "LOK", E, "editorial", "How it looks on the plate."),
    d("versatility", "versatility", "Most versatile", "VRS", E, "editorial", "How many occasions and variations it suits."),
  ],
  countries: [
    d("economy", "size of economy", "Biggest economy", "ECO", M, "worldbank", "Gross domestic product at purchasing power parity."),
    d("military", "military spending", "Biggest military", "MIL", M, "worldbank", "Annual military spending in US dollars."),
    d("tourism", "visitors", "Most visited", "VIS", M, "worldbank", "International tourist arrivals in a normal year (2015 to 2019)."),
    d("culture", "heritage", "Richest heritage", "HER", M, "unesco", "Number of UNESCO World Heritage sites."),
    d("landscape", "scenery", "Best scenery", "SCN", E, "editorial", "Variety and drama of the natural landscape."),
    d("cuisine", "food", "Best food", "FOD", E, "editorial", "Reputation of the national cuisine."),
  ],
  // The five things flag designers agree on, plus how well known the flag is. "Boldness" was dropped: it repeated colour and uniqueness.
  flags: [
    d("colors", "colour", "Most colourful", "COL", M, "wikidata", "Number of colours on the flag."),
    d("recognition", "recognisability", "Most recognisable", "REC", M, "wikipedia-pageviews", "How often the flag's Wikipedia article is read in a year."),
    d("simplicity", "simplicity", "Simplest", "SMP", E, "editorial", "Could a child draw it from memory?"),
    d("symbolism", "symbolism", "Most meaningful", "SYM", E, "editorial", "How much the colours and shapes stand for."),
    d("uniqueness", "uniqueness", "Most unique", "UNQ", E, "editorial", "How unlike every other flag it is."),
  ],
  books: [
    d("plot", "plot", "Best plot", "PLT", E, "editorial", "Structure, stakes and payoff."),
    d("prose", "writing", "Best writing", "PRS", E, "editorial", "Quality of the sentences."),
    d("characters", "characters", "Best characters", "CHR", E, "editorial", "How alive the people in it feel."),
    d("worldbuilding", "worldbuilding", "Best world", "WLD", E, "editorial", "Depth of the setting."),
    d("legacy", "legacy", "Biggest legacy", "LEG", E, "editorial", "Influence on what came after."),
    d("pageturner", "page-turning pull", "Biggest page-turner", "PGT", E, "editorial", "How hard it is to put down."),
  ],
  music: [
    d("vocals", "vocals", "Best voice", "VOX", E, "editorial", "Range, tone and control."),
    d("songwriting", "songwriting", "Best songwriter", "SNG", E, "editorial", "Melody and lyrics they wrote themselves."),
    d("hits", "hit count", "Most hits", "HIT", E, "editorial", "Chart success across a career."),
    d("stage", "stage presence", "Best live show", "LIV", E, "editorial", "What a concert is like."),
    d("legacy", "legacy", "Biggest legacy", "LEG", E, "editorial", "Influence on the artists who followed."),
    d("longevity", "longevity", "Longest career", "LNG", E, "editorial", "Years at or near the top."),
  ],
  history: [
    d("leadership", "leadership", "Best leader", "LDR", E, "editorial", "Getting people to follow."),
    d("intellect", "brains", "Smartest", "INT", E, "editorial", "Original thinking and learning."),
    d("courage", "courage", "Bravest", "CRG", E, "editorial", "Risk taken for what they believed."),
    d("influence", "influence", "Most influential", "INF", M, "pantheon", "Historical Popularity Index: how widely and how long they have been remembered."),
    d("charisma", "charisma", "Most charming", "CHA", E, "editorial", "Personal magnetism."),
    d("strategy", "strategy", "Best strategist", "STR", E, "editorial", "Planning several moves ahead."),
  ],
  // Gods, heroes and monsters: rated on what the myths say they did. Nothing measures a god.
  mythology: [
    d("power", "raw power", "Strongest", "PWR", E, "editorial", "Strength and divine power, as the myths tell it."),
    d("intellect", "wisdom", "Wisest", "WIS", E, "editorial", "Wisdom, cunning and foresight in the stories."),
    d("speed", "speed", "Fastest", "SPD", E, "editorial", "How quickly they move or strike in the stories."),
    d("durability", "toughness", "Toughest", "DUR", E, "editorial", "How hard they are to wound or kill."),
    d("combat", "fighting skill", "Best fighter", "CMB", E, "editorial", "Skill in battle, apart from raw power."),
  ],
  // Real animals, rated relative to each other from size, strength and known behaviour.
  animals: [
    d("power", "strength", "Strongest", "PWR", E, "editorial", "Size and strength: how much force it can bring."),
    d("intellect", "brains", "Smartest", "INT", E, "editorial", "Problem solving, memory and learning, from studies of the species."),
    d("speed", "speed", "Fastest", "SPD", E, "editorial", "Top speed on land, in water or in the air."),
    d("durability", "toughness", "Toughest", "DUR", E, "editorial", "Armour, bulk and how hard it is to bring down."),
    d("combat", "fighting skill", "Best fighter", "CMB", E, "editorial", "Weapons and willingness to fight: teeth, claws, venom, nerve."),
  ],
  // Famous people. Every number is a judgement, so only qualities people admire are rated.
  celebrities: [
    d("fame", "fame", "Most famous", "FAM", E, "editorial", "How widely they are recognised around the world."),
    d("talent", "talent", "Most talented", "TAL", E, "editorial", "Skill at the thing they are famous for."),
    d("charisma", "charisma", "Most charming", "CHA", E, "editorial", "Presence on screen, on stage and in interviews."),
    d("style", "style", "Most stylish", "STY", E, "editorial", "Fashion and image."),
    d("influence", "influence", "Most influential", "INF", E, "editorial", "How much they shape culture and other people."),
    d("longevity", "longevity", "Longest career", "LNG", E, "editorial", "Years at or near the top."),
  ],
  // NFL players. Eras and positions differ too much for one box score, so every number is a rubric rating that two
  // models made blind and agreed on (see backend/src/content), against all-time greats at each position.
  gridiron: [
    d("passing", "passing", "Best passer", "PAS", E, "editorial", "Arm, accuracy and reading a defence."),
    d("rushing", "running", "Best runner", "RUN", E, "editorial", "Carrying the ball: vision, power and breakaway speed."),
    d("receiving", "receiving", "Best receiver", "REC", E, "editorial", "Hands, routes and yards after the catch."),
    d("defense", "defense", "Best defender", "DEF", E, "editorial", "Sacks, tackles, coverage and takeaways."),
    d("athleticism", "athleticism", "Most athletic", "ATH", E, "editorial", "Speed, strength and agility for their size."),
    d("impact", "impact", "Biggest impact", "IMP", E, "editorial", "MVPs, All-Pro teams, Super Bowls and how they changed the game."),
  ],
  // Whole franchises and clubs. Trophies are rated from the real counts; the rest are judgements.
  teams: [
    d("titles", "trophies", "Most decorated", "TRO", E, "editorial", "Championships and major trophies, from the real counts."),
    d("legacy", "history", "Greatest history", "HIS", E, "editorial", "Legends, eras and moments that made the franchise."),
    d("fans", "fanbase", "Biggest fanbase", "FAN", E, "editorial", "How many people follow them, at home and around the world."),
    d("recent", "recent form", "In form", "FRM", E, "editorial", "How good they have been over the last few seasons."),
    d("look", "look", "Best look", "LOK", E, "editorial", "Badge or logo, colours and kit."),
    d("home", "home ground", "Best home ground", "HOM", E, "editorial", "The stadium or arena, and the noise on a big night."),
  ],
  desserts: [
    d("taste", "taste", "Tastiest", "TST", E, "editorial", "Depth and balance of flavour."),
    d("sweetness", "sweetness", "Sweetest", "SWT", E, "editorial", "How sweet it is as usually served."),
    d("richness", "richness", "Richest", "RCH", E, "editorial", "Butter, cream, chocolate: how heavy it is."),
    d("comfort", "comfort", "Most comforting", "CMF", E, "editorial", "Warm, familiar, made-at-home feeling."),
    d("presentation", "presentation", "Best looking", "LOK", E, "editorial", "How it looks on the plate."),
    d("lightness", "lightness", "Lightest", "LGT", E, "editorial", "Fresh and easy after a big meal."),
  ],
  // Loadout gear: invented objects, so every number is editorial by nature.
  gear: [
    d("damage", "damage", "Hardest hitting", "DMG", E, "editorial", "Harm done per use."),
    d("range", "reach", "Longest reach", "RNG", E, "editorial", "Effective distance."),
    d("utility", "usefulness", "Most useful", "UTL", E, "editorial", "How many problems it solves."),
    d("tech", "tech", "Most advanced", "TEC", E, "editorial", "Level of technology."),
    d("stealth", "stealth", "Stealthiest", "STL", E, "editorial", "How hard it is to notice."),
    d("firepower", "firepower", "Most firepower", "FPR", E, "editorial", "Mounted weapons."),
    d("loyalty", "loyalty", "Most loyal", "LOY", E, "editorial", "Will they stay when it gets bad?"),
    d("power", "raw power", "Strongest", "PWR", E, "editorial", "How much force it brings."),
    d("speed", "speed", "Fastest", "SPD", E, "editorial", "How quickly it moves or acts."),
    d("durability", "toughness", "Toughest", "DUR", E, "editorial", "How much punishment it can take."),
    d("intellect", "brains", "Smartest", "INT", E, "editorial", "How clever an ally is."),
    d("combat", "fighting skill", "Best fighter", "CMB", E, "editorial", "An ally's skill in a fight."),
  ],
};

export const FAMILY_OF: Record<string, keyof typeof STAT_FAMILIES> = {
  fictional: "characters", superheroes: "characters", villains: "characters", "heroes-villains": "characters", anime: "characters", videogames: "characters", disney: "characters", movies: "characters",
  pokemon: "pokemon", nba: "basketball", football: "football", films: "films", shows: "shows", food: "food", geography: "countries", flags: "flags", books: "books", music: "music", history: "history",
  mythology: "mythology", animals: "animals", celebrities: "celebrities",
  nfl: "gridiron", "nba-teams": "teams", "nfl-teams": "teams", "football-clubs": "teams", cartoons: "characters", "cartoon-shows": "shows", "anime-series": "shows", desserts: "desserts", "tv-characters": "characters", "superhero-titles": "shows",
  weapons: "gear", gadgets: "gear", allies: "gear", vehicles: "gear", traps: "gear",
};

/** Every definition by key. Keys shared between families (power, speed, impact) keep the first, most general wording. */
const BY_KEY = new Map<string, StatDef>();
for (const defs of Object.values(STAT_FAMILIES)) for (const def of defs) if (!BY_KEY.has(def.key)) BY_KEY.set(def.key, def);

export const statDefs = (topic: string): StatDef[] => STAT_FAMILIES[FAMILY_OF[topic] ?? "characters"] ?? [];
/**
 * A community draft's stat. Its key is `c<n>-<slug of the author's name>` (see custom.ts), so the name is read back
 * from the slug: "c0-crunch-factor" is "crunch factor", code "CRU".
 */
function customDef(key: string): StatDef | undefined {
  const m = /^c\d+-(.+)$/.exec(key);
  if (!m) return undefined;
  const label = m[1]!.replace(/-/g, " ");
  return d(key, label, `Most ${label}`, label.replace(/ /g, "").slice(0, 3).toUpperCase(), E, "editorial", "Set by the game's author.");
}

/** A community draft's stat by its author's name; every other key as it is. */
export const plainStat = (key: string) => customDef(key)?.label ?? key;

/** The definition of a stat, as worded for a topic when the topic is known. */
export const statDef = (key: string, topic?: string): StatDef | undefined => (topic ? statDefs(topic).find((s) => s.key === key) : undefined) ?? BY_KEY.get(key) ?? customDef(key);
export const statLabel = (key: string, topic?: string) => statDef(key, topic)?.label ?? key;
export const statBest = (key: string, topic?: string) => statDef(key, topic)?.best ?? key;
export const statCode = (key: string, topic?: string) => statDef(key, topic)?.code ?? key.slice(0, 3).toUpperCase();

const PROV = provenance as Record<string, Record<string, string[]>>;
/** Whether this item's number for this stat was computed from the cited source (not estimated). */
export const isMeasured = (topic: string, itemId: string, key: string) => PROV[topic]?.[itemId]?.includes(key) ?? false;

/** Sources a topic's numbers draw on, for the credits line. */
export function sourcesFor(topic: string): Source[] {
  const ids = new Set(statDefs(topic).filter((s) => s.method === "measured" || s.source !== "editorial").map((s) => s.source));
  return [...ids].map((id) => SOURCES[id]);
}
