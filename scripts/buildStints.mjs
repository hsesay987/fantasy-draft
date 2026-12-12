// Adds `facts.stints` to every NBA player: each team they played for and the seasons there, from the
// Basketball-Reference season tables in backend/data/nba. Spin drafts use it so an era-and-team spin
// ("1990s, Chicago Bulls") only offers players who were really on that team in that decade.
//
//   node scripts/buildStints.mjs && npm run sync:shared
//
// A stint's years are season start years (2003 means 2003-04), the same as `facts.from` and `facts.to`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE = path.join(root, "app/topicDraft/catalogs/nba.json");

function csv(file) {
  const text = fs.readFileSync(path.join(root, "backend/data/nba", file), "utf8");
  const rows = [];
  let cur = [""], q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur[cur.length - 1] += '"'; i++; } else q = false; } else cur[cur.length - 1] += c; }
    else if (c === '"') q = true;
    else if (c === ",") cur.push("");
    else if (c === "\n") { rows.push(cur); cur = [""]; }
    else if (c !== "\r") cur[cur.length - 1] += c;
  }
  if (cur.length > 1) rows.push(cur);
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z ]/g, "").toLowerCase().trim();
const num = (x) => (x == null || x === "" || x === "NA" ? null : Number(x));

const career = csv("Player Career Info.csv");
const totals = csv("Player Totals.csv");
const abbrev = csv("Team Abbrev.csv");

// The same player-id match buildStats.mjs uses: the longest career with that name.
const idByName = new Map();
for (const c of career) {
  const k = norm(c.player), span = num(c.to) - num(c.from), prev = idByName.get(k);
  if (!prev || span > prev.span) idByName.set(k, { id: c.player_id, span });
}
const teamName = new Map(abbrev.map((t) => [`${t.season}|${t.abbreviation}`, t.team]));

// Season rows per player. Traded players also get a combined row (TOT, 2TM, 3TM...), which is skipped.
const seasonsById = new Map();
for (const r of totals) {
  const team = teamName.get(`${r.season}|${r.team}`);
  if (!team) continue;
  const list = seasonsById.get(r.player_id) ?? [];
  list.push({ year: num(r.season) - 1, team });
  seasonsById.set(r.player_id, list);
}

/** Consecutive seasons with one team become one stint; a return to a team later is a new stint. */
function stintsOf(seasons) {
  const out = [];
  for (const s of [...seasons].sort((a, b) => a.year - b.year)) {
    const last = out[out.length - 1];
    if (last && last.team === s.team && s.year - last.to <= 1) last.to = s.year;
    else out.push({ team: s.team, from: s.year, to: s.year });
  }
  return out;
}

const items = JSON.parse(fs.readFileSync(FILE, "utf8"));
let missing = 0;
for (const it of items) {
  const id = idByName.get(norm(it.name))?.id;
  const seasons = id && seasonsById.get(id);
  if (!seasons?.length) { missing++; console.warn(`no seasons for ${it.name}`); continue; }
  it.facts = { ...it.facts, stints: stintsOf(seasons) };
}
fs.writeFileSync(FILE, JSON.stringify(items, null, 1) + "\n");
console.log(`nba.json: stints for ${items.length - missing} of ${items.length} players`);
