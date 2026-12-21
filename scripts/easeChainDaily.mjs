// Rebuilds the future of each Six Degrees daily list to the Normal rules in app/topicDraft/chain/deal.ts: both people from
// the topic's well-known list, 2 or 3 links apart, careers no more than 10 years apart. Today's puzzle and the four after it
// keep their place, as does every past one, so no puzzle changes while someone might be playing it. Also writes each
// file's `known` list, so later rebuilds start from the same people.
// Run: node scripts/easeChainDaily.mjs [topic ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(root, "app/topicDraft/chain/data");
const START = Date.UTC(2026, 11, 20), DAYS = 365, FEW = 2, MOST = 3, YEARS = 10, GAP = 14, KEEP_AHEAD = 4;
const today = Math.max(1, Math.floor((Date.now() - START) / 86_400_000) + 1);
const keyOf = ([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`);

for (const topic of process.argv.slice(2).length ? process.argv.slice(2) : ["nba", "film", "nfl", "soccer", "tv"]) {
  const file = path.join(DIR, `${topic}.json`), f = JSON.parse(fs.readFileSync(file, "utf8"));
  const at = new Map(f.people.map((p, i) => [p[0], i]));
  const groupsOf = f.people.map(() => []);
  f.groups.forEach(([, , who], g) => who.forEach((p) => groupsOf[p].push(g)));
  const known = f.known ?? [...new Set([...f.daily, ...f.practice].flat())].sort((x, y) => at.get(x) - at.get(y));
  const ends = known.map((id) => at.get(id)), inEnds = new Set(ends);
  // Links from each well-known person to the others, as far as MOST, worked out once each.
  const near = new Map();
  const around = (from) => {
    if (near.has(from)) return near.get(from);
    const dist = new Map([[from, 0]]), seen = new Set(), queue = [from], out = new Map();
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i], d = dist.get(u);
      if (inEnds.has(u) && u !== from) out.set(u, d);
      if (d >= MOST) continue;
      for (const g of groupsOf[u]) {
        if (seen.has(g)) continue;
        seen.add(g);
        for (const v of f.groups[g][2]) if (!dist.has(v)) { dist.set(v, d + 1); queue.push(v); }
      }
    }
    near.set(from, out);
    return out;
  };
  const apart = (p, q) => Math.max(p[2], q[2]) - Math.min(p[3], q[3]);
  let s = [...topic].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };

  const kept = f.daily.slice(0, today + KEEP_AHEAD), daily = [...kept], used = new Set(kept.map(keyOf));
  const order = [...ends];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let next = 0;
  while (daily.length < DAYS) {
    const recent = new Set(daily.slice(-GAP).flat().map((id) => at.get(id)));
    let found = null;
    for (let tries = 0; tries < order.length && !found; tries++) {
      const a = order[next++ % order.length];
      if (recent.has(a)) continue;
      const fits = [...around(a)].filter(([b, d]) => d >= FEW && !recent.has(b) && apart(f.people[a], f.people[b]) <= YEARS && !used.has(keyOf([f.people[a][0], f.people[b][0]])));
      if (!fits.length) continue;
      const [b] = fits[Math.floor(rand() * fits.length)];
      found = rand() < 0.5 ? [f.people[a][0], f.people[b][0]] : [f.people[b][0], f.people[a][0]];
    }
    if (!found) throw new Error(`${topic}: ran out of pairs at day ${daily.length + 1}`);
    used.add(keyOf(found));
    daily.push(found);
  }
  const { practice, ...rest } = f;
  fs.writeFileSync(file, JSON.stringify({ ...rest, daily, practice, known }) + "\n");
  console.log({ topic, kept: kept.length, rebuilt: daily.length - kept.length, known: known.length });
}
