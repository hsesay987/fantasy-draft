// Finished games for signed-in players go to the API, which keeps the history behind the stats page. Guests send nothing.
import { identityHeaders } from "./plan";
import { buildTeams } from "../topicDraft/core";
import type { GameState } from "../topicDraft/core";
import type { GameSetup } from "../play/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export type StatResult = "win" | "loss" | "done";

const signedIn = () => { try { return !!localStorage.getItem("authToken"); } catch { return false; } };

export function recordStat(game: string, result: StatResult, opts: { pool?: string | null; score?: number | null } = {}): void {
  if (!signedIn()) return;
  const score = opts.score == null ? null : Math.max(0, Math.min(1, opts.score));
  void fetch(`${API_URL}/stats`, { method: "POST", headers: { "Content-Type": "application/json", ...identityHeaders() }, body: JSON.stringify({ game, pool: opts.pool ?? null, result, score }) }).catch(() => {});
}

/**
 * A finished local game: against AI it is a win when a human's team scored highest, otherwise a loss; solo and
 * pass-and-play games are recorded as played. The score is the best human team's rating out of 100.
 */
export function recordLocalGame(setup: GameSetup, state: GameState): void {
  if (!signedIn()) return;
  let result: StatResult = "done", score: number | null = null;
  try {
    const { teams } = buildTeams(setup, state);
    const humans = teams.filter((t) => !setup.aiPlayers.includes(t.player));
    if (humans.length) score = Math.max(...humans.map((t) => t.baseline)) / 100;
    if (setup.aiPlayers.length && teams.length > 1) {
      const top = [...teams].sort((a, b) => b.baseline - a.baseline)[0]!;
      result = setup.aiPlayers.includes(top.player) ? "loss" : "win";
    }
  } catch { /* formats without teams (party games) are just recorded as played */ }
  recordStat(setup.format, result, { pool: setup.pool, score });
}
