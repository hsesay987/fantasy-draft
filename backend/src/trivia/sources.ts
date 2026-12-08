// Where each trivia pool gets its facts. Wikidata (CC0) for most; Pokémon come from PokéAPI (see pokeapi.ts).
import type { Source } from "./wikidata";

/** A university or college, not a high school or prep academy. */
const COLLEGE = /^(?!.*(high school|academy|preparatory|community college|junior college|college of the|mt\. )).*(universit|college|institute|state\b|a&m|polytechnic)/i;

export const WIKIDATA: Record<string, Source> = {
  // Albums: who made them, when, and on which label. Famous albums have pages in many languages.
  music: { where: "?item wdt:P31 wd:Q482994.", minSitelinks: 25, limit: 900, facts: [
    { key: "artist", pid: "P175", kind: "item" }, { key: "year", pid: "P577", kind: "year" }, { key: "label", pid: "P264", kind: "item" },
  ] },
  // Novels (Wikidata keeps the form of a work in P7937).
  books: { where: "?item wdt:P7937 wd:Q8261.", minSitelinks: 28, limit: 900, facts: [
    { key: "author", pid: "P50", kind: "item" }, { key: "year", pid: "P577", kind: "year" }, { key: "country", pid: "P495", kind: "item" },
  ] },
  films: { where: "?item wdt:P31 wd:Q11424.", minSitelinks: 45, limit: 900, facts: [
    { key: "director", pid: "P57", kind: "item" }, { key: "year", pid: "P577", kind: "year" }, { key: "country", pid: "P495", kind: "item" }, { key: "composer", pid: "P86", kind: "item" },
  ] },
  shows: { where: "?item wdt:P31 wd:Q5398426.", minSitelinks: 22, limit: 700, facts: [
    { key: "network", pid: "P449", kind: "item" }, { key: "year", pid: "P580", kind: "year" }, { key: "country", pid: "P495", kind: "item" }, { key: "creator", pid: "P170", kind: "item" },
  ] },
  videogames: { where: "?item wdt:P31 wd:Q7889.", minSitelinks: 18, limit: 900, facts: [
    { key: "developer", pid: "P178", kind: "item" }, { key: "publisher", pid: "P123", kind: "item" }, { key: "year", pid: "P577", kind: "year" }, { key: "series", pid: "P179", kind: "item" },
  ] },
  disney: { where: "?item wdt:P31 wd:Q202866. ?item wdt:P272 ?pc. VALUES ?pc { wd:Q1047410 wd:Q127552 }", minSitelinks: 20, limit: 300, facts: [
    { key: "director", pid: "P57", kind: "item" }, { key: "year", pid: "P577", kind: "year" }, { key: "composer", pid: "P86", kind: "item" }, { key: "studio", pid: "P272", kind: "item" },
  ] },
  anime: { where: "?item wdt:P31 wd:Q63952888.", minSitelinks: 12, limit: 500, facts: [
    { key: "studio", pid: "P272", kind: "item" }, { key: "year", pid: "P580", kind: "year" }, { key: "basedOn", pid: "P144", kind: "item" }, { key: "director", pid: "P57", kind: "item" },
  ] },
  football: { where: "?item wdt:P31 wd:Q476028.", minSitelinks: 40, limit: 600, facts: [
    { key: "country", pid: "P17", kind: "item" }, { key: "venue", pid: "P115", kind: "item" }, { key: "year", pid: "P571", kind: "year" }, { key: "league", pid: "P118", kind: "item" },
  ] },
  superheroes: { where: "?item wdt:P106 wd:Q188784.", minSitelinks: 15, limit: 500, facts: [
    { key: "creator", pid: "P170", kind: "item" }, { key: "universe", pid: "P1080", kind: "item" }, { key: "year", pid: "P571", kind: "year" }, { key: "team", pid: "P463", kind: "item" },
  ] },
  history: { where: [
    { tag: "Painter", where: "?item wdt:P106 wd:Q1028181; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Composer", where: "?item wdt:P106 wd:Q36834; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Philosopher", where: "?item wdt:P106 wd:Q4964182; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Monarch", where: "?item wdt:P106 wd:Q116; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Mathematician", where: "?item wdt:P106 wd:Q170790; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Physicist", where: "?item wdt:P106 wd:Q169470; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Inventor", where: "?item wdt:P106 wd:Q205375; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Astronomer", where: "?item wdt:P106 wd:Q11063; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Explorer", where: "?item wdt:P106 wd:Q11900058; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Poet", where: "?item wdt:P106 wd:Q49757; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Sculptor", where: "?item wdt:P106 wd:Q1281618; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Architect", where: "?item wdt:P106 wd:Q42973; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
    { tag: "Chemist", where: "?item wdt:P106 wd:Q593644; wdt:P570 ?died. FILTER(YEAR(?died) < 1990)" },
  ], minSitelinks: 90, limit: 120, facts: [
    { key: "born", pid: "P569", kind: "year" }, { key: "died", pid: "P570", kind: "year" }, { key: "country", pid: "P27", kind: "item" }, { key: "occupation", pid: "P106", kind: "item" },
  ] },
  // Gods and goddesses from the big pantheons, with their families.
  mythology: { where: [
    { tag: "Greek", where: "?item wdt:P31 wd:Q22989102." },
    { tag: "Greek", where: "?item wdt:P31 wd:Q113103481." },
    { tag: "Titans", where: "?item wdt:P31 wd:Q45713." },
    { tag: "Roman", where: "?item wdt:P31 wd:Q11688446." },
    { tag: "Egyptian", where: "?item wdt:P31 wd:Q146083." },
    { tag: "Norse", where: "?item wdt:P31 wd:Q16513881." },
    { tag: "Hindu", where: "?item wdt:P31 wd:Q979507." },
  ], minSitelinks: 20, limit: 150, facts: [
    { key: "father", pid: "P22", kind: "item" }, { key: "mother", pid: "P25", kind: "item" }, { key: "spouse", pid: "P26", kind: "item" }, { key: "child", pid: "P40", kind: "item" },
  ] },
  // NFL players (members of an NFL team): their college and who drafted them.
  nfl: { where: "?item wdt:P106 wd:Q19204627; wdt:P54 ?team. ?team wdt:P118 wd:Q1215884.", minSitelinks: 8, limit: 900, facts: [
    { key: "college", pid: "P69", kind: "item", keep: COLLEGE }, { key: "drafted", pid: "P647", kind: "item" }, { key: "born", pid: "P569", kind: "year" },
    { key: "position", pid: "P413", kind: "item" },
  ] },
  // NBA players, the same way.
  nba: { where: "?item wdt:P106 wd:Q3665646; wdt:P54 ?team. ?team wdt:P118 wd:Q155223.", minSitelinks: 25, limit: 700, facts: [
    { key: "college", pid: "P69", kind: "item", keep: COLLEGE }, { key: "drafted", pid: "P647", kind: "item" }, { key: "born", pid: "P569", kind: "year" },
  ] },
  // Animated television series, for Cartoon Shows. Anime is its own class, so it is not in this list.
  "cartoon-shows": { where: "VALUES ?cls { wd:Q581714 wd:Q117467246 } ?item wdt:P31 ?cls. FILTER NOT EXISTS { ?item wdt:P31 wd:Q63952888 } FILTER NOT EXISTS { ?item wdt:P495 wd:Q17 }", minSitelinks: 25, limit: 500, facts: [
    { key: "network", pid: "P449", kind: "item" }, { key: "year", pid: "P580", kind: "year" }, { key: "country", pid: "P495", kind: "item" }, { key: "creator", pid: "P170", kind: "item" },
  ] },
  // Living stars born after 1945: the names people know from screens, stages and charts.
  celebrities: { where: [
    { tag: "Actor", where: "?item wdt:P106 wd:Q33999; wdt:P569 ?b. FILTER(YEAR(?b) > 1945) FILTER NOT EXISTS { ?item wdt:P570 [] }" },
    { tag: "Singer", where: "?item wdt:P106 wd:Q177220; wdt:P569 ?b. FILTER(YEAR(?b) > 1945) FILTER NOT EXISTS { ?item wdt:P570 [] }" },
    { tag: "Rapper", where: "?item wdt:P106 wd:Q2252262; wdt:P569 ?b. FILTER(YEAR(?b) > 1945) FILTER NOT EXISTS { ?item wdt:P570 [] }" },
    { tag: "Comedian", where: "?item wdt:P106 wd:Q245068; wdt:P569 ?b. FILTER(YEAR(?b) > 1945) FILTER NOT EXISTS { ?item wdt:P570 [] }" },
    { tag: "TV Host", where: "?item wdt:P106 wd:Q947873; wdt:P569 ?b. FILTER(YEAR(?b) > 1945) FILTER NOT EXISTS { ?item wdt:P570 [] }" },
    { tag: "Model", where: "?item wdt:P106 wd:Q4610556; wdt:P569 ?b. FILTER(YEAR(?b) > 1945) FILTER NOT EXISTS { ?item wdt:P570 [] }" },
  ], minSitelinks: 80, limit: 150, facts: [
    { key: "born", pid: "P569", kind: "year" }, { key: "country", pid: "P27", kind: "item" },
  ] },
};

// Topics that ask the same questions as another: Football Clubs uses the club facts Football already asks about, and
// Anime Series the series facts the Anime pool already asks about.
WIKIDATA["football-clubs"] = WIKIDATA.football!;
WIKIDATA["anime-series"] = WIKIDATA.anime!;
