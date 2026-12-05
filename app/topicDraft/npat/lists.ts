// NPAT's accepted-answer lists, one per category, built offline by scripts/buildNpat.ts.
// Room screens must not import this file (it bundles every answer); they use ./categories instead.
import name from "./data/name.json";
import place from "./data/place.json";
import animal from "./data/animal.json";
import thing from "./data/thing.json";
import superhero from "./data/superhero.json";
import footballer from "./data/footballer.json";
import film from "./data/film.json";
import food from "./data/food.json";
import country from "./data/country.json";
import pokemon from "./data/pokemon.json";
import musician from "./data/musician.json";
import tv from "./data/tv.json";
import nbaplayer from "./data/nbaplayer.json";
import nflplayer from "./data/nflplayer.json";
import { setListSource, type NpatEntry } from "./source";

export const NPAT_LISTS: Record<string, NpatEntry[]> = {
  name, place, animal, thing, superhero, footballer, film, food, country, pokemon, musician, tv, nbaplayer, nflplayer,
} as Record<string, NpatEntry[]>;

/** The entries for a category, most familiar first; empty for an unknown category. */
export const listOf = (category: string): NpatEntry[] => (Object.hasOwn(NPAT_LISTS, category) ? NPAT_LISTS[category]! : []);

// Importing this module is what lets the engine score answers (see source.ts).
setListSource(listOf);
