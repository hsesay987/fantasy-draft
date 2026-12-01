// Build the trivia bank from real data (Wikidata, PokéAPI) instead of asking an AI to remember facts.
//   npm run trivia:ingest -- films --dry       fetch + build, print a sample, write nothing
//   npm run trivia:ingest -- films             store the new categories and surveys
//   npm run trivia:ingest -- all --replace     rebuild every pool, replacing earlier rows from the same source
//   npm run trivia:ingest -- all --bundle      write them into app/topicDraft/trivia/sourced.json instead, so they ship
//                                              with the game and work with no database (capped per pool to keep it small)
//   npm run trivia:ingest -- anime --opentdb   use Open Trivia DB questions instead (CC BY-SA 4.0; see src/trivia/opentdb.ts).
//                                              Database only: --bundle keeps one source per pool, so it refuses --opentdb.
// Fetched data is cached in backend/.cache/trivia so templates can be tuned without hitting the sources again.
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import fs from "fs";
import path from "path";
import { buildCategories, buildSurveys } from "../trivia/build";
import type { Entity, Spec } from "../trivia/model";
import { buildOpenTdbCategories, fetchCategory, OPENTDB, type RawQ } from "../trivia/opentdb";
import { fetchPokemon, POKEMON_SPEC } from "../trivia/pokeapi";
import { ANIMALS_SPEC, fetchAnimals } from "../trivia/animals";
import { WIKIDATA } from "../trivia/sources";
import { SPECS } from "../trivia/templates";
import { fetchEntities } from "../trivia/wikidata";

const CACHE = path.join(__dirname, "../../.cache/trivia");
const BUNDLE = path.join(__dirname, "../../../app/topicDraft/trivia/sourced.json");
/** Per pool, so the shipped file stays small: every game screen that offers trivia loads it. */
const BUNDLE_CATS = 30, BUNDLE_SURVEYS = 25;

async function load(pool: string, refresh: boolean): Promise<{ entities: Entity[]; spec: Spec; source: string }> {
  const file = path.join(CACHE, `${pool}.json`);
  const source = pool === "pokemon" ? "pokeapi" : "wikidata";
  const spec = pool === "pokemon" ? POKEMON_SPEC : pool === "animals" ? ANIMALS_SPEC : SPECS[pool]!;
  if (!refresh && fs.existsSync(file)) return { entities: JSON.parse(fs.readFileSync(file, "utf8")), spec, source };
  const entities = pool === "pokemon" ? await fetchPokemon() : pool === "animals" ? await fetchAnimals() : await fetchEntities(WIKIDATA[pool]!);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(entities));
  return { entities, spec, source };
}

/** Open Trivia DB questions for one pool, cached like the other sources. */
async function loadOpenTdb(pool: string, refresh: boolean): Promise<RawQ[]> {
  const file = path.join(CACHE, `opentdb-${pool}.json`);
  if (!refresh && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  const raw = await fetchCategory(OPENTDB[pool]!.cat);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(raw));
  return raw;
}

(async () => {
  const args = process.argv.slice(2);
  const flags = new Set(args.filter((a) => a.startsWith("--")));
  const target = args.find((a) => !a.startsWith("--")) ?? "all";
  const opentdb = flags.has("--opentdb");
  if (opentdb && flags.has("--bundle")) { console.error("--opentdb cannot be combined with --bundle"); process.exit(1); }
  const all = opentdb ? Object.keys(OPENTDB) : ["pokemon", "animals", ...Object.keys(WIKIDATA)];
  const pools = target === "all" ? all : [target];
  const dry = flags.has("--dry");
  const bundle = flags.has("--bundle");
  const prisma = dry || bundle ? null : (await import("../lib/prisma")).default;
  const bundled: Record<string, unknown> = bundle ? JSON.parse(fs.readFileSync(BUNDLE, "utf8")) : {};
  const { moderate } = await import("../lib/moderation");
  const { prismaStore } = await import("../services/trivia.service");

  for (const pool of pools) {
    if (!all.includes(pool)) { console.error(`unknown pool ${pool}`); continue; }
    let cats, surveys, source: string, found: number;
    if (opentdb) {
      const raw = await loadOpenTdb(pool, flags.has("--refresh"));
      ({ cats, surveys, source, found } = { cats: buildOpenTdbCategories(raw, OPENTDB[pool]!.label), surveys: [], source: "opentdb", found: raw.length });
    } else {
      const { entities, spec, source: src } = await load(pool, flags.has("--refresh"));
      ({ cats, surveys, source, found } = { cats: buildCategories(entities, spec), surveys: buildSurveys(entities, spec), source: src, found: entities.length });
    }
    console.log(`${pool.padEnd(12)} ${String(found).padStart(4)} ${opentdb ? "questions" : "entities"} -> ${cats.length} categories, ${surveys.length} surveys`);
    if (dry) {
      for (const c of cats.slice(0, 3)) console.log("  ", c.name, "|", c.clues.map((k) => `${k.q} => ${k.right} (${k.wrong.join(", ")})`).join("\n      "));
      for (const s of surveys.slice(0, 3)) console.log("  ", s.q, "|", s.answers.join(", "), "| decoys:", s.decoys.join(", "));
      continue;
    }
    if (bundle) {
      const ok = async (texts: string[]) => (await moderate(texts)).ok;
      const keptCats = [];
      for (const c of cats) if (keptCats.length < BUNDLE_CATS && (await ok([c.name, ...c.clues.flatMap((k) => [k.q, k.right, ...k.wrong])]))) keptCats.push(c);
      const keptSurveys = [];
      for (const sv of surveys) if (keptSurveys.length < BUNDLE_SURVEYS && (await ok([sv.q, ...sv.answers, ...sv.decoys]))) keptSurveys.push(sv);
      bundled[pool] = { source, categories: keptCats, surveys: keptSurveys };
      console.log(`   bundled ${keptCats.length} categories, ${keptSurveys.length} surveys`);
      continue;
    }
    if (flags.has("--replace")) {
      await prisma!.triviaCategory.deleteMany({ where: { pool, source } });
      await prisma!.triviaSurvey.deleteMany({ where: { pool, source } });
    }
    let c = 0, s = 0, blocked = 0;
    for (const cat of cats) {
      if (!(await moderate([cat.name, ...cat.clues.flatMap((k) => [k.q, k.right, ...k.wrong])])).ok) { blocked++; continue; }
      if (await prismaStore.addCategory(pool, cat, source)) c++;
    }
    for (const sv of surveys) {
      if (!(await moderate([sv.q, ...sv.answers, ...sv.decoys])).ok) { blocked++; continue; }
      if (await prismaStore.addSurvey(pool, sv, source)) s++;
    }
    console.log(`   stored +${c} categories +${s} surveys (${blocked} blocked by moderation)`);
  }
  if (bundle) {
    const sorted = Object.fromEntries(Object.keys(bundled).sort().map((k) => [k, bundled[k]]));
    fs.writeFileSync(BUNDLE, JSON.stringify(sorted) + "\n");
    console.log(`wrote ${path.relative(process.cwd(), BUNDLE)}; run \`npm run sync:shared\` from the repo root`);
  }
  process.exit(0);
})();
