// Squad leaderboards: who leads each daily puzzle today and over the week, each game, and each topic inside a game.
// Games rank by wins, then average score, then games played; tied players share a rank (1, 1, 3).

export type Period = "week" | "month" | "all";
export const PERIODS: Period[] = ["week", "month", "all"];
export const PERIOD_MS: Record<Period, number | null> = { week: 7 * 86_400_000, month: 30 * 86_400_000, all: null };

export type BoardStat = { userId: string; game: string; pool: string | null; result: string; score: number | null; createdAt: Date };
export type BoardDaily = { userId: string; game: string; day: string; score: number };
export type BoardMember = { userId: string; name: string };

export type Rank = { rank: number; name: string; me: boolean; played: number; wins: number; best: number | null; avg: number | null };
export type GameBoard = { game: string; plays: number; rows: Rank[]; topics: { pool: string; plays: number; rows: Rank[] }[] };
export type DailyBoard = { day: string; games: { game: string; rows: { rank: number; name: string; me: boolean; score: number }[] }[]; week: { rank: number; name: string; me: boolean; points: number; days: number }[] };
export type SquadBoard = { period: Period; daily: DailyBoard; games: GameBoard[]; mine: { game: string; rank: number; of: number }[] };

/** Pinpoint, Common Thread and Six Degrees keep their topic in the game id ("pinpoint:films"): split it out. Dailies have their own board. */
export function gameAndTopic(game: string, pool: string | null): { game: string; pool: string | null } | null {
  if (game.startsWith("daily:")) return null;
  const m = /^(pinpoint|thread|chain):(.+)$/.exec(game);
  return m ? { game: m[1]!, pool: m[2]! } : { game, pool };
}

const pct = (x: number) => Math.round(x * 100);

/** Standard competition ranking over already-sorted rows: equal keys share a rank, the next rank skips. */
function ranked<T>(rows: T[], same: (a: T, b: T) => boolean): (T & { rank: number })[] {
  return rows.map((r, i) => ({ ...r, rank: i > 0 && same(rows[i - 1]!, r) ? 0 : i + 1 })).map((r, i, all) => {
    if (r.rank) return r;
    let j = i;
    while (j > 0 && !all[j]!.rank) j--;
    return { ...r, rank: all[j]!.rank };
  });
}

function rankPlayers(stats: BoardStat[], names: Map<string, string>, me: string): Rank[] {
  const by = new Map<string, BoardStat[]>();
  for (const s of stats) by.set(s.userId, [...(by.get(s.userId) ?? []), s]);
  const rows = [...by.entries()].filter(([u]) => names.has(u)).map(([u, rs]) => {
    const scores = rs.map((r) => r.score).filter((x): x is number => x != null);
    return {
      name: names.get(u)!, me: u === me, played: rs.length, wins: rs.filter((r) => r.result === "win").length,
      best: scores.length ? pct(Math.max(...scores)) : null, avg: scores.length ? pct(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    };
  });
  rows.sort((a, b) => b.wins - a.wins || (b.avg ?? -1) - (a.avg ?? -1) || b.played - a.played || a.name.localeCompare(b.name));
  return ranked(rows, (a, b) => a.wins === b.wins && a.avg === b.avg && a.played === b.played);
}

/** UTC days, newest first: today and the six before it. */
export function lastWeek(now: number): string[] {
  return Array.from({ length: 7 }, (_, i) => new Date(now - i * 86_400_000).toISOString().slice(0, 10));
}

export function buildBoard(members: BoardMember[], me: string, rawStats: BoardStat[], dailies: BoardDaily[], period: Period, now: number): SquadBoard {
  const names = new Map(members.map((m) => [m.userId, m.name]));
  const since = PERIOD_MS[period];
  const stats = rawStats
    .filter((s) => names.has(s.userId) && (since == null || s.createdAt.getTime() >= now - since))
    .flatMap((s) => { const g = gameAndTopic(s.game, s.pool); return g ? [{ ...s, ...g }] : []; });

  const byGame = new Map<string, BoardStat[]>();
  for (const s of stats) byGame.set(s.game, [...(byGame.get(s.game) ?? []), s]);
  const games: GameBoard[] = [...byGame.entries()].map(([game, rs]) => {
    const byPool = new Map<string, BoardStat[]>();
    for (const r of rs) if (r.pool) byPool.set(r.pool, [...(byPool.get(r.pool) ?? []), r]);
    const topics = [...byPool.entries()].map(([pool, ps]) => ({ pool, plays: ps.length, rows: rankPlayers(ps, names, me) })).sort((a, b) => b.plays - a.plays);
    return { game, plays: rs.length, rows: rankPlayers(rs, names, me), topics };
  }).sort((a, b) => b.plays - a.plays);

  const week = lastWeek(now);
  const today = week[0]!;
  const ds = dailies.filter((d) => names.has(d.userId) && week.includes(d.day));
  const todayGames = [...new Set(ds.filter((d) => d.day === today).map((d) => d.game))].sort();
  const dailyGames = todayGames.map((game) => {
    const rows = ds.filter((d) => d.day === today && d.game === game).map((d) => ({ name: names.get(d.userId)!, me: d.userId === me, score: pct(d.score) }));
    rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return { game, rows: ranked(rows, (a, b) => a.score === b.score) };
  });
  const points = new Map<string, { points: number; days: Set<string> }>();
  for (const d of ds) {
    const p = points.get(d.userId) ?? { points: 0, days: new Set<string>() };
    p.points += pct(d.score);
    p.days.add(d.day);
    points.set(d.userId, p);
  }
  const weekRows = [...points.entries()].map(([u, p]) => ({ name: names.get(u)!, me: u === me, points: p.points, days: p.days.size }));
  weekRows.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  const mine = games.flatMap((g) => { const r = g.rows.find((x) => x.me); return r ? [{ game: g.game, rank: r.rank, of: g.rows.length }] : []; });
  return { period, daily: { day: today, games: dailyGames, week: ranked(weekRows, (a, b) => a.points === b.points) }, games, mine };
}
