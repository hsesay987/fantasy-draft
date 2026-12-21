// Builds Six Degrees of Film's file: who was in the cast of which film, and the daily pairs. Casts come from Wikidata
// (CC0): every feature film with a page on 30 or more Wikipedias, its cast (P161) and its voice cast (P725).
//
//   node scripts/buildChainFilms.mjs --pull   fetch from Wikidata into .cache/chain-films.json, then build
//   node scripts/buildChainFilms.mjs          build again from the fetched copy
//   npm run sync:shared
//
// Only actors count: someone with no acting occupation on Wikidata (a politician in a documentary, archive footage) is
// left out, and so is anyone in DROP. People in one film only are left out too: they never shorten a chain.
// Both ends of every puzzle come from scripts/chainFilmsKnown.json, a hand-checked list of well-known actors.
// Daily pairs already in the file are kept in place, so a rebuild never changes a puzzle people have played. Pass
// --fresh to draw them all again.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(root, "app/topicDraft/chain/data/film.json");
const CACHE = path.join(root, ".cache/chain-films.json");
const KNOWN = path.join(root, "scripts/chainFilmsKnown.json");
const DAILY = 365, PRACTICE = 300, MIN = 3, MAX = 4, ROUTES = 3, SITELINKS = 30;
/** Film, animated film, 3D film, live-action/animated film, comedy film: the kinds Wikidata gives feature films. */
const KINDS = ["Q11424", "Q202866", "Q229390", "Q29168811", "Q506240"];
/** Actor, film actor, voice actor, television actor, stage actor, character actor, comedian. */
const ACTING = ["Q33999", "Q10800557", "Q2405480", "Q10798782", "Q2259451", "Q948329", "Q245068"];
/** People who link almost everyone through cameos or appearances as themselves, so every puzzle would be the same
 * puzzle: Stan Lee, Alfred Hitchcock, Donald Trump, Larry King, Jay Leno. */
const DROP = new Set(["Q181900", "Q7374", "Q22686", "Q213430", "Q218718"]);

async function pull() {
  const wait = (ms) => new Promise((z) => setTimeout(z, ms));
  async function ask(query) {
    let why = "";
    for (let t = 0; t < 6; t++) {
      try {
        const r = await fetch("https://query.wikidata.org/sparql", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/sparql-results+json", "user-agent": "toppic-six-degrees-build/1.0" },
          body: new URLSearchParams({ query }),
          signal: AbortSignal.timeout(70_000),
        });
        if (r.ok) return (await r.json()).results.bindings;
        why = `HTTP ${r.status}`;
        await wait(Math.min(Number(r.headers.get("retry-after")) || 5 * (t + 1), 90) * 1000);
      } catch (e) { why = e.message; await wait(4000 * (t + 1)); }
    }
    throw new Error(why);
  }
  async function each(jobs, f) {
    jobs = [...jobs];
    await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = jobs.shift()) !== undefined;) await f(j); }));
  }
  const q = (v) => v.value.match(/Q\d+$/)?.[0];
  const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const V = (c) => c.map((x) => `wd:${x}`).join(" ");

  const films = {};
  const years = Array.from({ length: new Date().getUTCFullYear() + 1 - 1920 }, (_, i) => 1920 + i);
  await each(years, async (y) => {
    for (const b of await ask(`SELECT DISTINCT ?f ?n WHERE { ?f wdt:P577 ?d . hint:Prior hint:rangeSafe true .
      FILTER(?d >= "${y}-01-01T00:00:00Z"^^xsd:dateTime && ?d < "${y + 1}-01-01T00:00:00Z"^^xsd:dateTime)
      VALUES ?t { ${V(KINDS)} } ?f wdt:P31 ?t ; wikibase:sitelinks ?n . FILTER(?n >= ${SITELINKS}) }`)) {
      const f = q(b.f), had = films[f];
      films[f] = { n: Number(b.n.value), year: Math.min(had?.year ?? 9999, y), cast: [] };
    }
  });
  console.log("films", Object.keys(films).length);
  await each(chunks(Object.keys(films), 120).flatMap((c) => [[c, "P161"], [c, "P725"]]), async ([c, prop]) => {
    for (const b of await ask(`SELECT ?f ?p WHERE { VALUES ?f { ${V(c)} } ?f wdt:${prop} ?p }`)) {
      const p = q(b.p);
      if (p && !films[q(b.f)].cast.includes(p)) films[q(b.f)].cast.push(p);
    }
  });
  const count = new Map();
  for (const f of Object.values(films)) for (const p of f.cast) count.set(p, (count.get(p) ?? 0) + 1);
  const people = {};
  const ids = [...count].filter(([, n]) => n >= 2).map(([p]) => p);
  console.log("people in 2+ films", ids.length);
  // Many names are now only under "mul" (one label for every language), not "en".
  await each(chunks([...Object.keys(films), ...ids], 400), async (c) => {
    for (const b of await ask(`SELECT ?p ?l ?n ?w WHERE { VALUES ?p { ${V(c)} } ?p rdfs:label ?l ; wikibase:sitelinks ?n . FILTER(LANG(?l) = "en" || LANG(?l) = "mul")
      OPTIONAL { ?w schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> } }`)) {
      const p = q(b.p), had = people[p];
      if (had && b.l["xml:lang"] !== "en") continue;
      people[p] = { name: b.l.value, n: Number(b.n.value), page: b.w ? decodeURIComponent(b.w.value.split("/wiki/")[1]).replace(/_/g, " ") : null, acts: had?.acts ?? false };
    }
  });
  await each(chunks(ids, 400), async (c) => {
    for (const b of await ask(`SELECT DISTINCT ?p WHERE { VALUES ?p { ${V(c)} } VALUES ?o { ${V(ACTING)} } ?p wdt:P106 ?o }`)) if (people[q(b.p)]) people[q(b.p)].acts = true;
  });
  for (const [f, film] of Object.entries(films)) { film.title = people[f]?.name ?? null; delete people[f]; }
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify({ pulled: new Date().toISOString(), films, people }));
}

if (process.argv.includes("--pull")) await pull();
const { films, people } = JSON.parse(fs.readFileSync(CACHE, "utf8"));

// Films best known first, so a link names the film most people would think of.
const shown = Object.entries(films).filter(([, f]) => f.title).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
const keep = (p) => people[p]?.acts && !DROP.has(p);
const castOf = shown.map(([, f]) => f.cast.filter(keep));
const filmsOf = new Map();
castOf.forEach((cast, i) => { for (const p of cast) filmsOf.set(p, [...(filmsOf.get(p) ?? []), i]); });
const list = [...filmsOf].filter(([, fs]) => fs.length >= 2).map(([id, fs]) => ({ id, ...people[id], films: fs, from: Math.min(...fs.map((i) => shown[i][1].year)), to: Math.max(...fs.map((i) => shown[i][1].year)) }))
  .sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
const at = new Map(list.map((p, i) => [p.id, i]));
const groups = castOf.map((cast, i) => [i, shown[i][1].year, cast.filter((p) => at.has(p)).map((p) => at.get(p)).sort((a, b) => a - b)]).filter((g) => g[2].length >= 2);
const used = [...new Set(groups.map((g) => g[0]))].sort((a, b) => a - b), titleAt = new Map(used.map((f, i) => [f, i]));
const teams = used.map((f) => shown[f][1].title);

const near = list.map(() => new Set());
for (const [, , who] of groups) for (const a of who) for (const b of who) if (a !== b) near[a].add(b);
function reach(from) {
  const dist = new Map([[from, 0]]), ways = new Map([[from, 1]]), queue = [from];
  for (const u of queue) for (const v of near[u]) {
    if (!dist.has(v)) { dist.set(v, dist.get(u) + 1); queue.push(v); }
    if (dist.get(v) === dist.get(u) + 1) ways.set(v, (ways.get(v) ?? 0) + ways.get(u));
  }
  return { dist, ways };
}

if (process.argv.includes("--candidates")) {
  // Prints the best-known actors, to pick the hand-checked list from.
  for (const p of list.filter((p) => p.films.length >= 8).slice(0, Number(process.argv.at(-1)) || 400)) console.log([p.id, p.name, p.n, p.films.length, `${p.from}-${p.to}`, p.page ?? "-"].join("\t"));
  process.exit(0);
}

const known = JSON.parse(fs.readFileSync(KNOWN, "utf8")).map(([id, name]) => {
  if (!at.has(id)) console.warn(`skipped ${name}: not in the file`);
  return at.get(id);
}).filter((i) => i !== undefined);

let seed = 20261221;
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let z = seed; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
const pool = [];
for (const a of known) { const { dist, ways } = reach(a); for (const b of known) if (a < b && dist.get(b) >= MIN && dist.get(b) <= MAX && ways.get(b) >= ROUTES) pool.push([a, b]); }
for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
const id = (i) => list[i].id, keyOf = (a, b) => [a, b].sort().join("|");

const kept = fs.existsSync(OUT) && !process.argv.includes("--fresh") ? JSON.parse(fs.readFileSync(OUT, "utf8")).daily.filter(([a, b]) => at.has(a) && at.has(b)) : [];
const taken = new Set(kept.map(([a, b]) => keyOf(a, b))), daily = [...kept];
/** The next pair nobody has had, with neither end seen in the last `gap` puzzles. */
function draw(out, gap) {
  const recent = new Set(out.slice(-gap).flat());
  let i = pool.findIndex(([a, b]) => !taken.has(keyOf(id(a), id(b))) && !recent.has(id(a)) && !recent.has(id(b)));
  if (i < 0) i = pool.findIndex(([a, b]) => !taken.has(keyOf(id(a), id(b))));
  if (i < 0) throw new Error("ran out of pairs");
  const pair = rand() < 0.5 ? pool[i] : [pool[i][1], pool[i][0]];
  taken.add(keyOf(id(pair[0]), id(pair[1])));
  pool.splice(i, 1);
  out.push(pair.map(id));
}
while (daily.length < DAILY) draw(daily, 14);
const practice = [];
while (practice.length < PRACTICE) draw(practice, 14);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ topic: "film", kind: "film", people: list.map((p) => [p.id, p.name, p.from, p.to]), teams, groups: groups.map(([f, y, who]) => [titleAt.get(f), y, who]), daily, practice }) + "\n");
const pages = list.filter((p) => known.includes(at.get(p.id)) && p.page && p.page !== p.name).map((p) => `${p.name} -> ${p.page}`);
console.log({ films: teams.length, people: list.length, known: known.length, eligible: pool.length + daily.length + practice.length - kept.length, kb: Math.round(fs.statSync(OUT).size / 1024) });
if (pages.length) console.log("Wikipedia pages that differ from the name (add to app/sixdegrees/photos.ts):\n" + pages.join("\n"));
