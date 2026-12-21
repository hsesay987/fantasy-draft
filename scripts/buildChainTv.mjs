// Builds Six Degrees of TV's file: who was in the main cast of which show, and the daily pairs. Shows come from Wikidata
// (CC0); main casts come from the "starring" and "voices" lists on each show's English Wikipedia page (CC BY-SA 4.0,
// credited in the footer). Where a show page names three people or fewer, or only points at a list, its season pages are read too.
//
//   node scripts/buildChainTv.mjs --pull   fetch into .cache/chain-tv.json, then build (about five minutes; if it stops,
//                                          run it again and it carries on from the pages already read)
//   node scripts/buildChainTv.mjs          build again from the fetched copy
//   npm run sync:shared
//
// Main cast only: Wikidata's own cast lists mix in guests, and guests put nearly everyone two links apart. Any two people
// in a show's main cast link, even from different seasons. scripts/chainTvCasts.json holds main casts written by hand for
// known shows whose pages have none. Both ends of every puzzle come from scripts/chainTvKnown.json, a hand-checked list.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeChain } from "./chainPairs.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const OUT = path.join(root, "app/topicDraft/chain/data/tv.json");
const CACHE = path.join(root, ".cache/chain-tv.json"), PAGES = path.join(root, ".cache/chain-tv-pages.json");
const { casts: HAND, extra: EXTRA } = read(path.join(root, "scripts/chainTvCasts.json"));
const SITELINKS = 20;
/** Television series, miniseries, animated series, web series, sitcom. */
const KINDS = ["Q5398426", "Q1259759", "Q117467246", "Q526877", "Q170238"];
/** Actor, film actor, voice actor, television actor, stage actor, character actor, comedian, stand-up comedian. */
const ACTING = ["Q33999", "Q10800557", "Q2405480", "Q10798782", "Q2259451", "Q948329", "Q245068", "Q18545066"];

/** The name people type, where Wikidata now shows another. */
const ALIAS = { "Meghan, Duchess of Sussex": "Meghan Markle" };

/** The main cast in a page's infobox: `links` are page titles, `plain` are names the page does not link there. */
function mainCast(text) {
  let field = "";
  for (const key of ["starring", "voices"]) {
    const m = text.match(new RegExp(`\\n\\s*\\|\\s*${key}\\s*=([\\s\\S]*?)(?=\\n\\s*\\|\\s*[a-z_0-9]+\\s*=|\\n\\}\\})`, "i"));
    if (m) field += `\n${m[1]}`;
  }
  field = field.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/gi, "");
  const LINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, bare = (s) => s.replace(/ \([^)]*\)$/, "").trim();
  const links = [...field.matchAll(LINK)].map((m) => m[1].trim()).filter((x) => !/^(list of|file:|category:)|characters$/i.test(x));
  // The page of the person named, never their character (Jerry Seinfeld plays Jerry Seinfeld); an exact title beats the rest.
  const all = [...text.matchAll(LINK)].filter((m) => !/character/i.test(m[1]));
  const elsewhere = new Map([...all.flatMap((m) => [[bare(m[1]), m[1].trim()], [(m[2] ?? m[1]).trim(), m[1].trim()]]), ...all.map((m) => [m[1].trim(), m[1].trim()])]);
  const plain = [];
  for (const item of field.replace(LINK, "\n").split(/\n|\*|<br[^>]*>|\{\{|\}\}|\|/i).map((s) => s.trim())) {
    if (!/^\p{Lu}[\p{L}.'’-]*( (\p{Lu}|de|del|van|von|la|le)[\p{L}.'’-]*){1,3}$/u.test(item)) continue;
    if (elsewhere.has(item)) links.push(elsewhere.get(item)); else plain.push(item);
  }
  const year = text.match(/\|\s*(?:first_aired|released|release_date)\s*=[^\n]*?(\d{4})/i);
  return { links: [...new Set(links)], plain: [...new Set(plain)], year: year ? Number(year[1]) : null };
}

async function pull() {
  const wait = (ms) => new Promise((z) => setTimeout(z, ms));
  async function post(url, body, accept) {
    let why = "";
    for (let t = 0; t < 10; t++) {
      try {
        const r = await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept, "user-agent": "six-degrees-build/1.0" }, body: new URLSearchParams(body), signal: AbortSignal.timeout(70_000) });
        if (r.ok) return await r.json();
        why = `HTTP ${r.status}`;
        await wait(((Number(r.headers.get("retry-after")) || 3 * (t + 1)) + 1) * 1000);
      } catch (e) { why = e.message; await wait(3000 * (t + 1)); }
    }
    throw new Error(why);
  }
  const ask = async (query) => (await post("https://query.wikidata.org/sparql", { query }, "application/sparql-results+json")).results.bindings;
  // Wikipedia refuses parallel requests, so these go one at a time.
  const wiki = async (body) => { const r = await post("https://en.wikipedia.org/w/api.php", { action: "query", format: "json", formatversion: "2", redirects: "1", maxlag: "5", ...body }, "application/json"); await wait(400); if (!r.query) throw new Error(JSON.stringify(r).slice(0, 200)); return r.query; };
  const each = async (jobs, f) => { jobs = [...jobs]; await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = jobs.shift()) !== undefined;) await f(j); })); };
  const q = (v) => v.value.match(/Q\d+$/)?.[0];
  const title = (v) => decodeURIComponent(v.value.split("/wiki/")[1]).replace(/_/g, " ");
  const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const V = (c) => c.map((x) => `wd:${x}`).join(" ");

  const shows = {};
  await each(KINDS, async (k) => {
    for (const b of await ask(`SELECT ?s ?n ?w ?d WHERE { ?s wdt:P31 wd:${k} ; wikibase:sitelinks ?n . FILTER(?n >= ${SITELINKS}) ?w schema:about ?s ; schema:isPartOf <https://en.wikipedia.org/> . OPTIONAL { ?s wdt:P580|wdt:P577 ?d } }`)) {
      const had = shows[q(b.s)], y = b.d ? Number(b.d.value.slice(0, 4)) || null : null;
      shows[q(b.s)] = { n: Number(b.n.value), page: title(b.w), year: Math.min(had?.year ?? 9999, y ?? 9999) };
    }
  });
  for (const b of await ask(`SELECT ?s ?n ?w ?d WHERE { VALUES ?t { ${[...EXTRA, ...Object.keys(HAND)].map((x) => `${JSON.stringify(x)}@en`).join(" ")} } ?w schema:name ?t ; schema:isPartOf <https://en.wikipedia.org/> ; schema:about ?s . ?s wikibase:sitelinks ?n . OPTIONAL { ?s wdt:P580|wdt:P577 ?d } }`)) {
    shows[q(b.s)] ??= { n: Number(b.n.value), page: title(b.w), year: b.d ? Number(b.d.value.slice(0, 4)) : 9999 };
  }
  const found = new Set(Object.values(shows).map((s) => s.page));
  console.log("shows", Object.keys(shows).length, "not found:", [...EXTRA, ...Object.keys(HAND)].filter((t) => !found.has(t)).join("; ") || "none");
  const pages = fs.existsSync(PAGES) ? read(PAGES) : {};
  async function readPages(titles) {
    for (const c of chunks(titles.filter((t) => !pages[t]), 40)) {
      const r = await wiki({ titles: c.join("|"), prop: "revisions", rvprop: "content", rvslots: "main", rvsection: "0" });
      const to = new Map([...(r.normalized ?? []), ...(r.redirects ?? [])].map((x) => [x.from, x.to])), text = new Map(r.pages.map((p) => [p.title, p.revisions?.[0].slots.main.content]));
      for (const t of c) { let x = t; for (let i = 0; i < 3 && to.has(x); i++) x = to.get(x); pages[t] = mainCast(text.get(x) ?? ""); }
      fs.writeFileSync(PAGES, JSON.stringify(pages));
      console.log("pages read", Object.keys(pages).length);
    }
  }
  await readPages(Object.values(shows).map((s) => s.page));
  const casts = new Map(Object.entries(shows).map(([id, s]) => [id, [pages[s.page]]]));
  const bareShows = Object.keys(shows).filter((id) => pages[shows[id].page].links.length < 4);
  const seasons = [];
  await each(chunks(bareShows, 120), async (c) => {
    for (const b of await ask(`SELECT ?s ?w WHERE { hint:Query hint:optimizer "None" . VALUES ?s { ${V(c)} } ?z wdt:P179 ?s . ?z wdt:P31 wd:Q3464665 . ?w schema:about ?z ; schema:isPartOf <https://en.wikipedia.org/> }`)) seasons.push([q(b.s), title(b.w)]);
  });
  console.log("shows with no more than three names on their page", bareShows.length, "season pages for them", seasons.length);
  await readPages(seasons.map((x) => x[1]));
  for (const [id, page] of seasons) casts.get(id).push(pages[page]);

  // Page titles to people, then plain names to people through the show's own cast on Wikidata.
  const who = new Map(), titles = [...new Set([...[...casts.values()].flat().flatMap((c) => c.links), ...Object.values(HAND).flat()])].map((t) => t[0].toUpperCase() + t.slice(1).replace(/_/g, " "));
  await each(chunks(titles.filter((t) => !/["\\]/.test(t)), 400), async (c) => {
    for (const b of await ask(`SELECT ?t ?p WHERE { VALUES ?t { ${c.map((x) => `${JSON.stringify(x)}@en`).join(" ")} } ?w schema:name ?t ; schema:isPartOf <https://en.wikipedia.org/> ; schema:about ?p }`)) who.set(b.t.value, q(b.p));
  });
  for (const c of chunks(titles.filter((t) => !who.has(t)), 50)) {
    const r = await wiki({ titles: c.join("|"), prop: "pageprops", ppprop: "wikibase_item" });
    const to = new Map([...(r.normalized ?? []), ...(r.redirects ?? [])].map((x) => [x.from, x.to])), item = new Map((r.pages ?? []).map((p) => [p.title, p.pageprops?.wikibase_item]));
    for (const t of c) { let x = t; for (let i = 0; i < 3 && to.has(x); i++) x = to.get(x); if (item.get(x)) who.set(t, item.get(x)); }
  }
  const named = new Map();
  await each(chunks([...casts].filter(([id, cs]) => HAND[shows[id].page] || cs.some((c) => c.plain.length)).map(([id]) => id), 40), async (c) => {
    for (const b of await ask(`SELECT ?s ?p ?l WHERE { VALUES ?s { ${V(c)} } ?s wdt:P161|wdt:P725|wdt:P170 ?p . ?p rdfs:label ?l . FILTER(LANG(?l) = "en" || LANG(?l) = "mul") }`)) named.set(`${q(b.s)}|${b.l.value}`, q(b.p));
  });
  const find = (t) => who.get(t[0].toUpperCase() + t.slice(1).replace(/_/g, " "));
  for (const [id, s] of Object.entries(shows)) {
    const cs = casts.get(id), hand = HAND[s.page] ?? [];
    s.cast = [...new Set([...cs.flatMap((c) => c.links.map(find)), ...cs.flatMap((c) => c.plain.map((n) => named.get(`${id}|${n}`))), ...hand.map((n) => named.get(`${id}|${n}`) ?? find(n))].filter(Boolean))];
    s.lost = hand.filter((n) => !(named.get(`${id}|${n}`) ?? find(n)));
    s.year = Math.min(s.year, pages[s.page].year ?? 9999);
  }
  const people = {}, ids = [...new Set(Object.values(shows).flatMap((s) => s.cast))];
  await each(chunks(ids, 400), async (c) => {
    for (const b of await ask(`SELECT ?p ?l ?n ?w WHERE { VALUES ?p { ${V(c)} } ?p wdt:P31 wd:Q5 ; rdfs:label ?l ; wikibase:sitelinks ?n . FILTER(LANG(?l) = "en" || LANG(?l) = "mul") OPTIONAL { ?w schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> } }`)) {
      const p = q(b.p), had = people[p];
      if (had && b.l["xml:lang"] !== "en") continue;
      people[p] = { name: b.l.value, n: Number(b.n.value), page: b.w ? title(b.w) : null };
    }
  });
  await each(chunks(ids, 400), async (c) => { for (const b of await ask(`SELECT DISTINCT ?p WHERE { VALUES ?p { ${V(c)} } VALUES ?o { ${V(ACTING)} } ?p p:P106/ps:P106 ?o }`)) if (people[q(b.p)]) people[q(b.p)].acts = true; });
  fs.writeFileSync(CACHE, JSON.stringify({ pulled: new Date().toISOString(), shows, people }));
  console.log("people", Object.keys(people).length, "hand names not found:", Object.values(shows).flatMap((s) => s.lost).join("; ") || "none");
}

if (process.argv.includes("--pull")) { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); await pull(); }
const { shows, people } = read(CACHE);

// Shows best known first, so a link names the show most people would think of.
const squads = Object.entries(shows).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
  .map(([, s]) => ({ team: s.page.replace(/ \([^)]*\)$/, ""), season: s.year, who: s.cast.filter((p) => people[p]?.acts) }))
  .filter((s) => s.who.length > 1 && s.season < 9999);
const years = new Map();
for (const s of squads) for (const p of s.who) years.set(p, [...(years.get(p) ?? []), s.season]);
const list = [...years].map(([id, ys]) => ({ id, name: ALIAS[people[id].name] ?? people[id].name, n: people[id].n, from: Math.min(...ys), to: Math.max(...ys) })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
if (!process.argv.includes("--check")) {
  const known = read(path.join(root, "scripts/chainTvKnown.json")).map(([id]) => id);
  writeChain({ out: OUT, topic: "tv", kind: "film", people: list, squads, known, seed: 20261221, fresh: process.argv.includes("--fresh") });
}
