// Finished games for signed-in players, and the totals the stats page shows. Guests keep nothing on the server.
import { captureError } from "../lib/monitoring";

export type StatInput = { game: string; pool?: string | null; result: "win" | "loss" | "done"; score?: number | null };
export type StatRow = StatInput & { createdAt: Date };
export type GameTotals = { game: string; played: number; wins: number; losses: number; best: number | null; average: number | null; last: string };

const GAME = /^[a-z][a-z0-9:-]{1,40}$/;
/** A stat the API will store, or null for anything malformed. */
export function cleanStat(x: unknown): StatInput | null {
  const o = (x ?? {}) as Record<string, unknown>;
  if (typeof o.game !== "string" || !GAME.test(o.game)) return null;
  if (o.result !== "win" && o.result !== "loss" && o.result !== "done") return null;
  const score = o.score == null ? null : Number(o.score);
  if (score != null && !(score >= 0 && score <= 1)) return null;
  const pool = typeof o.pool === "string" && /^[a-z0-9:-]{1,40}$/.test(o.pool) ? o.pool : null;
  return { game: o.game, pool, result: o.result, score };
}

/** Totals per game, most played first. */
export function totals(rows: StatRow[]): GameTotals[] {
  const by = new Map<string, StatRow[]>();
  for (const r of rows) by.set(r.game, [...(by.get(r.game) ?? []), r]);
  return [...by.entries()].map(([game, rs]) => {
    const scores = rs.map((r) => r.score).filter((x): x is number => x != null);
    return {
      game, played: rs.length, wins: rs.filter((r) => r.result === "win").length, losses: rs.filter((r) => r.result === "loss").length,
      best: scores.length ? Math.max(...scores) : null, average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      last: new Date(Math.max(...rs.map((r) => +r.createdAt))).toISOString(),
    };
  }).sort((a, b) => b.played - a.played);
}

const db = () => require("../lib/prisma").default as typeof import("../lib/prisma").default; // eslint-disable-line @typescript-eslint/no-require-imports

/** Store one finished game. Never throws: losing a stat is better than breaking the end of a game. */
export async function recordStat(userId: string, s: StatInput): Promise<void> {
  try {
    await db().gameStat.create({ data: { userId, game: s.game, pool: s.pool ?? null, result: s.result, score: s.score ?? null } });
  } catch (e) {
    captureError(e, { where: "game_stat" });
  }
}

export async function statsFor(userId: string) {
  const rows = await db().gameStat.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5000, select: { game: true, pool: true, result: true, score: true, createdAt: true } });
  return { totals: totals(rows as StatRow[]), recent: rows.slice(0, 20) };
}
