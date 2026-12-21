// Shared by the Six Degrees builders for soccer, the NFL and TV: turns people and squads into a topic file, with a year of daily
// pairs and a practice list. Every pair is 3 or 4 links apart with at least three shortest chains.
import fs from "node:fs";
import path from "node:path";

const DAILY = 365, PRACTICE = 300, MIN = 3, MAX = 4, ROUTES = 3, GAP = 14;

/**
 * `people`: [{ id, name, from, to }], best known first. `squads`: [{ team, season, who: [id] }]. `known`: the ids puzzles
 * may start and end with. Daily pairs already in `out` keep their place unless `fresh`, so a rebuild never changes a
 * puzzle people have played.
 */
export function writeChain({ out, topic, kind, people, squads, known, seed, fresh }) {
  const at = new Map(people.map((p, i) => [p.id, i]));
  const groups = squads.map((g) => ({ ...g, who: [...new Set(g.who)].filter((id) => at.has(id)).map((id) => at.get(id)).sort((a, b) => a - b) }))
    .filter((g) => g.who.length > 1);
  if (kind !== "film") groups.sort((a, b) => a.season - b.season || a.team.localeCompare(b.team)); // casts stay best known first
  const of = people.map(() => []);
  groups.forEach((g, i) => { for (const p of g.who) of[p].push(i); });
  const near = [];
  const mates = (u) => (near[u] ??= [...new Set(of[u].flatMap((i) => groups[i].who))].filter((v) => v !== u));
  /** Links to every player up to MAX away, and how many different shortest chains get there. */
  function reach(from) {
    const dist = new Map([[from, 0]]), ways = new Map([[from, 1]]), queue = [from];
    for (const u of queue) {
      if (dist.get(u) >= MAX) break;
      for (const v of mates(u)) {
        if (!dist.has(v)) { dist.set(v, dist.get(u) + 1); queue.push(v); }
        if (dist.get(v) === dist.get(u) + 1) ways.set(v, (ways.get(v) ?? 0) + ways.get(u));
      }
    }
    return { dist, ways };
  }
  let s = seed;
  const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  const ends = known.map((id) => { if (!at.has(id)) throw new Error(`${id} is on the known list but not in the file`); return at.get(id); });
  const pool = [];
  for (const a of ends) { const { dist, ways } = reach(a); for (const b of ends) if (a < b && dist.get(b) >= MIN && ways.get(b) >= ROUTES) pool.push([people[a].id, people[b].id]); }
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const eligible = pool.length, keyOf = (p) => [...p].sort().join("|");
  const daily = fs.existsSync(out) && !fresh ? JSON.parse(fs.readFileSync(out, "utf8")).daily.filter(([a, b]) => at.has(a) && at.has(b)) : [];
  const used = new Set(daily.map(keyOf));
  /** The next pair nobody has had, with neither end seen in the last GAP puzzles. */
  function draw(list) {
    const recent = new Set(list.slice(-GAP).flat());
    const i = pool.findIndex((p) => !used.has(keyOf(p)) && !p.some((id) => recent.has(id)));
    if (i < 0) throw new Error("ran out of pairs");
    const [pair] = pool.splice(i, 1);
    used.add(keyOf(pair));
    list.push(rand() < 0.5 ? pair : [pair[1], pair[0]]);
  }
  while (daily.length < DAILY) draw(daily);
  const practice = [];
  while (practice.length < PRACTICE) draw(practice);
  const teams = [...new Set(groups.map((g) => g.team))], team = new Map(teams.map((t, i) => [t, i]));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ topic, ...(kind ? { kind } : {}), people: people.map((p) => [p.id, p.name, p.from, p.to]), teams, groups: groups.map((g) => [team.get(g.team), g.season, g.who]), daily, practice }) + "\n");
  console.log({ topic, people: people.length, squads: groups.length, teams: teams.length, known: ends.length, eligible, kb: Math.round(fs.statSync(out).size / 1024) });
}

export const plain = (s) => s.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();
