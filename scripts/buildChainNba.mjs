// Builds Daisy Chain's basketball file: every NBA, ABA and BAA player, who shared a team in which season, and the daily
// pairs. From the season tables in backend/data/nba.
//
//   node scripts/buildChainNba.mjs && npm run sync:shared
//
// Daily pairs already in the file are kept in place, so a rebuild with new seasons never changes a puzzle people have
// played. Pass --fresh to draw them all again.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(root, "app/topicDraft/chain/data/nba.json");
const DAILY = 365, PRACTICE = 300, MIN = 3, MAX = 4, ROUTES = 3;

function csv(file) {
  const [head, ...rows] = fs.readFileSync(path.join(root, "backend/data/nba", file), "utf8").trim().split(/\r?\n/)
    .map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"')));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const plain = (s) => s.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();

// A traded player has a combined row (2TM, 3TM, TOT) and one per team: only the real teams count.
const rows = csv("Player Totals.csv").filter((r) => !/^(\dTM|TOT)$/.test(r.team));
const teams = {}; // "season|code" -> name
for (const t of csv("Team Abbrev.csv")) teams[`${t.season}|${t.abbreviation}`] = t.team;

const people = new Map(), groups = new Map();
for (const r of rows) {
  const season = Number(r.season), p = people.get(r.player_id) ?? { id: r.player_id, name: r.player, from: season, to: season, games: 0 };
  p.from = Math.min(p.from, season); p.to = Math.max(p.to, season); p.games += Number(r.g) || 0;
  people.set(p.id, p);
  const key = `${season}|${r.team}`;
  if (!teams[key]) throw new Error(`No team name for ${key}`);
  groups.set(key, (groups.get(key) ?? new Set()).add(p.id));
}
const list = [...people.values()].sort((a, b) => b.games - a.games || a.id.localeCompare(b.id));
const at = new Map(list.map((p, i) => [p.id, i]));
const rosters = [...groups].map(([key, ids]) => ({ season: Number(key.split("|")[0]), team: teams[key], who: [...ids].map((id) => at.get(id)).sort((a, b) => a - b) }))
  .sort((a, b) => a.season - b.season || a.team.localeCompare(b.team));

const near = list.map(() => new Set());
for (const g of rosters) for (const a of g.who) for (const b of g.who) if (a !== b) near[a].add(b);
/** Links to every player, and how many different shortest chains get there. */
function reach(from) {
  const dist = new Map([[from, 0]]), ways = new Map([[from, 1]]), queue = [from];
  for (const u of queue) for (const v of near[u]) {
    if (!dist.has(v)) { dist.set(v, dist.get(u) + 1); queue.push(v); }
    if (dist.get(v) === dist.get(u) + 1) ways.set(v, (ways.get(v) ?? 0) + ways.get(u));
  }
  return { dist, ways };
}

// Both ends are players TopPic already drafts from, so every puzzle starts and ends with a name people know.
const known = JSON.parse(fs.readFileSync(path.join(root, "app/topicDraft/catalogs/nba.json"), "utf8")).map((k) => {
  const same = list.filter((p) => plain(p.name) === plain(k.name) && p.to - 1 >= (k.facts?.from ?? 0) && p.from - 1 <= (k.facts?.to ?? 9999));
  if (same.length !== 1) console.warn(`skipped ${k.name}: ${same.length} matches`);
  return same.length === 1 ? at.get(same[0].id) : null;
}).filter((i) => i !== null);

let seed = 20261220;
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let z = seed; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
const pool = [];
for (const a of known) { const { dist, ways } = reach(a); for (const b of known) if (a < b && dist.get(b) >= MIN && dist.get(b) <= MAX && ways.get(b) >= ROUTES) pool.push([a, b]); }
for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
const id = (i) => list[i].id, keyOf = (a, b) => [a, b].sort().join("|");

const kept = fs.existsSync(OUT) && !process.argv.includes("--fresh") ? JSON.parse(fs.readFileSync(OUT, "utf8")).daily.filter(([a, b]) => at.has(a) && at.has(b)) : [];
const used = new Set(kept.map(([a, b]) => keyOf(a, b))), daily = [...kept];
/** The next pair nobody has had, with neither end seen in the last `gap` puzzles. */
function draw(out, gap) {
  const recent = new Set(out.slice(-gap).flat());
  const i = pool.findIndex(([a, b]) => !used.has(keyOf(id(a), id(b))) && !recent.has(id(a)) && !recent.has(id(b)));
  if (i < 0) throw new Error("ran out of pairs");
  const pair = rand() < 0.5 ? pool[i] : [pool[i][1], pool[i][0]];
  used.add(keyOf(id(pair[0]), id(pair[1])));
  pool.splice(i, 1);
  out.push(pair.map(id));
}
while (daily.length < DAILY) draw(daily, 14);
const practice = [];
while (practice.length < PRACTICE) draw(practice, 14);

const names = [...new Set(rosters.map((g) => g.team))];
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ topic: "nba", people: list.map((p) => [p.id, p.name, p.from, p.to]), teams: names, groups: rosters.map((g) => [names.indexOf(g.team), g.season, g.who]), daily, practice }) + "\n");
console.log({ people: list.length, groups: rosters.length, known: known.length, eligible: pool.length + daily.length + practice.length - kept.length, kb: Math.round(fs.statSync(OUT).size / 1024) });
