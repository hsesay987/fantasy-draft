// Builds Six Degrees of Football's file: who was on which NFL or AFL team in which season, 1950 on, and the daily pairs.
// Rosters come from nflverse (https://github.com/nflverse/nflverse-data, CC BY 4.0: keep the credit in app/topicDraft/stats.ts).
//
//   node scripts/buildChainNfl.mjs --pull   fetch the season rosters into .cache/nflverse, then build
//   node scripts/buildChainNfl.mjs          build again from the fetched copy
//   npm run sync:shared
//
// Practice squads and players cut before the season do not count. A roster shows where a player ended the season, so a
// team he left in mid-season can be missing. Players with one season only are left out unless TopPic drafts them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { plain, writeChain } from "./chainPairs.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(root, ".cache/nflverse");
const FIRST = 1950, LAST = 2026;
const years = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);

/** Code -> name, or [last season of that name, name] in order. The codes change over the years and some are used twice. */
const TEAMS = {
  ARI: "Arizona Cardinals", ARZ: "Arizona Cardinals", ATL: "Atlanta Falcons", BAL: [[1983, "Baltimore Colts"], [9999, "Baltimore Ravens"]], BLT: "Baltimore Ravens", BOS: "Boston Patriots",
  BUF: "Buffalo Bills", CAR: "Carolina Panthers", CHB: "Chicago Bears", CHC: "Chicago Cardinals", CHI: "Chicago Bears", CHR: "Los Angeles Chargers", CIN: "Cincinnati Bengals", CLE: "Cleveland Browns", CLV: "Cleveland Browns",
  COW: "Dallas Cowboys", DAL: [[1952, "Dallas Texans (NFL)"], [9999, "Dallas Cowboys"]], DEN: "Denver Broncos", DET: "Detroit Lions", GB: "Green Bay Packers", HOU: [[1996, "Houston Oilers"], [9999, "Houston Texans"]], HST: "Houston Texans",
  IND: "Indianapolis Colts", JAX: "Jacksonville Jaguars", KC: "Kansas City Chiefs", LA: "Los Angeles Rams", LAC: "Los Angeles Chargers", LV: "Las Vegas Raiders", MIA: "Miami Dolphins", MIN: "Minnesota Vikings", NE: "New England Patriots",
  NO: "New Orleans Saints", NY: "New York Giants", NYG: "New York Giants", NYJ: "New York Jets", NYT: "New York Titans", NYY: "New York Yanks", OAK: "Oakland Raiders", PHI: "Philadelphia Eagles", PHO: "Phoenix Cardinals", PIT: "Pittsburgh Steelers",
  RAI: "Los Angeles Raiders", RAM: "Los Angeles Rams", SD: "San Diego Chargers", SEA: "Seattle Seahawks", SF: "San Francisco 49ers", SL: "St. Louis Rams", STL: [[1987, "St. Louis Cardinals"], [9999, "St. Louis Rams"]], TB: "Tampa Bay Buccaneers",
  TEN: [[1998, "Tennessee Oilers"], [9999, "Tennessee Titans"]], TEX: "Dallas Texans", WAS: "Washington",
};
/** Not on the team that season: practice squad, cut, retired, exempt, free agents. */
const AWAY = new Set(["DEV", "CUT", "TRC", "TRT", "RET", "EXE", "RFA", "UFA", "E14"]);
/** The rosters' names for players TopPic calls something else. */
const ALIAS = { "Michael Vick": "Mike Vick", "Sauce Gardner": "Ahmad Gardner" };

function nameOf(code, season) {
  const t = TEAMS[code];
  if (!t) throw new Error(`No team name for ${code} in ${season}`);
  return typeof t === "string" ? t : t.find(([last]) => season <= last)[1];
}
function csv(text) {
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
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

if (process.argv.includes("--pull")) {
  fs.mkdirSync(CACHE, { recursive: true });
  const jobs = [...years];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let y; (y = jobs.shift());) {
      const r = await fetch(`https://github.com/nflverse/nflverse-data/releases/download/rosters/roster_${y}.csv`);
      if (!r.ok) throw new Error(`${y}: HTTP ${r.status}`);
      fs.writeFileSync(path.join(CACHE, `roster_${y}.csv`), await r.text());
    }
  }));
}

const people = new Map(), squads = new Map();
for (const y of years) {
  for (const r of csv(fs.readFileSync(path.join(CACHE, `roster_${y}.csv`), "utf8"))) {
    if (AWAY.has(r.status) || !r.full_name) continue;
    const season = Number(r.season), id = r.gsis_id || `${plain(r.full_name)}-${r.birth_date.replace(/-/g, "") || "x"}`;
    const p = people.get(id) ?? { id, name: r.full_name, from: season, to: season, seasons: new Set() };
    p.from = Math.min(p.from, season); p.to = Math.max(p.to, season); p.seasons.add(season);
    people.set(id, p);
    const team = nameOf(r.team, season), key = `${season}|${team}`;
    (squads.get(key) ?? squads.set(key, { team, season, who: [] }).get(key)).who.push(id);
  }
}

// Both ends are players TopPic already drafts from. Same name, and a career that matches ours.
const bare = (s) => plain(s.replace(/ (Jr\.?|Sr\.?|II|III)$/, ""));
const known = [];
for (const k of JSON.parse(fs.readFileSync(path.join(root, "app/topicDraft/catalogs/nfl.json"), "utf8"))) {
  const gap = (p) => Math.abs(p.from - k.facts.from) + Math.abs(p.to - (k.facts.to ?? LAST));
  const best = [...people.values()].filter((p) => bare(p.name) === bare(ALIAS[k.name] ?? k.name)).sort((a, b) => gap(a) - gap(b))[0];
  if (!best || Math.abs(best.from - k.facts.from) > 2) { console.warn(`skipped ${k.name}: ${best ? `${best.from} to ${best.to}, not ${k.facts.from}` : "no such name"}`); continue; }
  best.name = k.name;
  known.push(best.id);
}
const star = new Set(known);
writeChain({
  out: path.join(root, "app/topicDraft/chain/data/nfl.json"), topic: "nfl", kind: "year", seed: 20261221, fresh: process.argv.includes("--fresh"), known,
  people: [...people.values()].filter((p) => p.seasons.size > 1 || star.has(p.id)).sort((a, b) => star.has(b.id) - star.has(a.id) || b.seasons.size - a.seasons.size || a.id.localeCompare(b.id)),
  squads: [...squads.values()],
});
