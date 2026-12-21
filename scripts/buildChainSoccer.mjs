// Builds Six Degrees of Soccer's file: who was at which club in which season, and the daily pairs. Club spells come from
// Wikidata (CC0): every club with a page on 45 or more Wikipedias, plus every club a player on the known list was at, and
// their players with pages on 20 or more. Clubs only: national teams would link too many stars at once.
//
//   node scripts/buildChainSoccer.mjs --pull   fetch from Wikidata into .cache/chain-soccer.json, then build
//   node scripts/buildChainSoccer.mjs          build again from the fetched copy
//   npm run sync:shared
//
// Dates are years, so a spell from 2010 to 2014 counts as the seasons 2010-11 to 2013-14, and two players who only
// passed each other in a summer do not link. Seasons before a player turned 16 are academy years and do not count.
// Both ends of every puzzle come from scripts/chainSoccerKnown.json, a hand-checked list.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeChain } from "./chainPairs.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(root, ".cache/chain-soccer.json");
const KNOWN = JSON.parse(fs.readFileSync(path.join(root, "scripts/chainSoccerKnown.json"), "utf8"));
const CLUB_WIKIS = 45, PLAYER_WIKIS = 20, LONGEST = 25;
/** Association football club, men's club, professional club, defunct club (New York Cosmos). */
const KINDS = ["Q476028", "Q103229495", "Q15944511", "Q94579592"];
/** Boca Juniors and a few others are only "sports club" on Wikidata: those count when their sport is football. */
const IS_CLUB = `{ VALUES ?k { ${KINDS.map((k) => `wd:${k}`).join(" ")} } ?t wdt:P31 ?k } UNION { ?t wdt:P31 wd:Q847017 ; wdt:P641 wd:Q2736 }`;

async function pull() {
  const wait = (ms) => new Promise((z) => setTimeout(z, ms));
  async function ask(query) {
    let why = "";
    for (let t = 0; t < 6; t++) {
      try {
        const r = await fetch("https://query.wikidata.org/sparql", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/sparql-results+json", "user-agent": "six-degrees-build/1.0" },
          body: new URLSearchParams({ query }),
          signal: AbortSignal.timeout(60_000),
        });
        if (r.ok) return (await r.json()).results.bindings;
        why = `HTTP ${r.status}`;
        await wait(Math.min(Number(r.headers.get("retry-after")) || 5 * (t + 1), 90) * 1000);
      } catch (e) { why = e.message; await wait(4000 * (t + 1)); }
    }
    throw new Error(why);
  }
  const each = (jobs, f) => { jobs = [...jobs]; return Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift()) !== undefined;) await f(j); })); };
  const q = (v) => v?.value.match(/Q\d+$/)?.[0], year = (v) => (/^\d{4}/.test(v?.value ?? "") ? Number(v.value.slice(0, 4)) : null);
  const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const V = (c) => c.map((x) => `wd:${x}`).join(" ");

  const clubs = {}, people = {}, spells = [];
  const club = (b) => { clubs[q(b.t)] = { n: Number(b.n.value), name: b.l.value }; };
  const page = "?w schema:about ?t ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?l .";
  await Promise.all([
    ask(`SELECT DISTINCT ?t ?l ?n WHERE { ${IS_CLUB} ?t wikibase:sitelinks ?n . FILTER(?n >= ${CLUB_WIKIS}) ${page} }`).then((r) => r.forEach(club)),
    ask(`SELECT DISTINCT ?t ?l ?n WHERE { VALUES ?p { ${V(KNOWN.map(([id]) => id))} } ?p wdt:P54 ?t . ${IS_CLUB} ?t wikibase:sitelinks ?n . ${page} }`).then((r) => r.forEach(club)),
  ]);
  console.log("clubs", Object.keys(clubs).length);
  await each(chunks(Object.keys(clubs), 6), async (c) => {
    for (const b of await ask(`SELECT ?p ?n ?t ?s ?e WHERE { VALUES ?t { ${V(c)} } ?st ps:P54 ?t . ?p p:P54 ?st ; wikibase:sitelinks ?n . FILTER(?n >= ${PLAYER_WIKIS}) FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank }
      OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e } }`)) {
      const p = q(b.p);
      if (!p) continue;
      people[p] = { n: Number(b.n.value), name: null, born: null };
      spells.push([p, q(b.t), year(b.s), year(b.e)]);
    }
  });
  // Many names are now only under "mul" (one label for every language), not "en".
  await each(chunks(Object.keys(people), 400), async (c) => {
    for (const b of await ask(`SELECT ?p ?l ?b WHERE { VALUES ?p { ${V(c)} } ?p rdfs:label ?l . FILTER(LANG(?l) = "en" || LANG(?l) = "mul") OPTIONAL { ?p wdt:P569 ?b } }`)) {
      const x = people[q(b.p)];
      if (!x.name || b.l["xml:lang"] === "en") x.name = b.l.value;
      x.born ??= year(b.b);
    }
  });
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify({ pulled: new Date().toISOString(), clubs, people, spells }));
  console.log("players", Object.keys(people).length, "spells", spells.length);
}

if (process.argv.includes("--pull")) await pull();
const { pulled, clubs, people, spells } = JSON.parse(fs.readFileSync(CACHE, "utf8"));
/** The season on now, by the year it ends: a new one starts in July. */
const now = Number(pulled.slice(0, 4)) + (Number(pulled.slice(5, 7)) >= 7 ? 1 : 0);
const clubName = (id) => clubs[id].name.replace(/ \(.*\)$/, "").replace(/ (A\.)?F\.C\.$| CF$/, "").replace(/^Paris Saint-Germain FC$/, "Paris Saint-Germain");

const known = new Map(KNOWN), latest = new Map();
for (const [p, , s] of spells) if (s) latest.set(p, Math.max(latest.get(p) ?? 0, s));
const squads = new Map(), career = new Map();
for (const [p, t, start, end] of spells) {
  const x = people[p];
  if (!start || !x.name || !x.born) continue;
  // No end year: still there when it is the player's latest club and a recent one, else only the first season is sure.
  const last = end ?? (start === latest.get(p) && start >= 2010 ? now : start + 1);
  if (last - start > LONGEST) continue;
  for (let y = Math.max(start + 1, x.born + 17); y <= last; y++) { // y: the year the season ends
    const key = `${y}|${t}`;
    (squads.get(key) ?? squads.set(key, { team: clubName(t), season: y, who: [] }).get(key)).who.push(p);
    const c = career.get(p) ?? { from: y, to: y };
    career.set(p, { from: Math.min(c.from, y), to: Math.max(c.to, y) });
  }
}
writeChain({
  out: path.join(root, "app/topicDraft/chain/data/soccer.json"), topic: "soccer", seed: 20261222, fresh: process.argv.includes("--fresh"), known: [...known.keys()],
  people: [...career].map(([id, c]) => ({ id, name: known.get(id) ?? people[id].name, ...c })).sort((a, b) => people[b.id].n - people[a.id].n || a.id.localeCompare(b.id)),
  squads: [...squads.values()],
});
