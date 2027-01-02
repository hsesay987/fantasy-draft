// Pure tournament scoring: who gets what for a finished game. Shared with the server, so types only come from elsewhere.
import type { FormatId, GameSetup } from "../../play/types";
import type { GameState } from "../core";
import type { MafiaState } from "../formats/mafia";
import type { PTState } from "../formats/partytrivia";
import type { NPState } from "../formats/npat";
import type { DigState } from "../formats/npatDig";
import type { SLState } from "../formats/sayless";
import type { TallState } from "../formats/tallorder";
import type { VPState } from "../formats/vowelplay";
import { winners as vowelWinners } from "../formats/vowelplay";
import { teamsFor } from "./teams";

export type Awards = Record<string, number>;

export const PLACE_POINTS = [5, 3, 2];
export const REST_POINTS = 1;
export const COOP_POINTS = 2;
export const DRAW_POINTS = 3;

export type Tournament = {
  plan: FormatId[];
  /** The topics the host chose for each planned game, parallel to `plan`. `null`: picked when that game is set up. */
  topics: (string[] | null)[];
  index: number;
  games: { format: FormatId; title: string; awards: Awards | null }[];
  totals: Record<string, number>;
  done: boolean;
  /** Players cut after each game (elimination): 0, 1 or 2. Missing on older tournaments, which means 0. */
  cut?: number;
  /** Cut players, in order, with the number of games played when they were cut. They watch the rest of the night. */
  out?: { name: string; after: number }[];
};

const placePoints = (place: number): number => PLACE_POINTS[place - 1] ?? REST_POINTS;
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** Equal scores share the place of the first of them; the next distinct score comes after all of them (9, 9, 4, 1 -> 5, 5, 2, 1). */
export function rankAwards(scores: Record<string, number>): Awards {
  const names = Object.keys(scores);
  return Object.fromEntries(names.map((n) => [n, placePoints(1 + names.filter((m) => scores[m]! > scores[n]!).length)]));
}

/** Players are ranked by their own scores; anyone seated with no entry gets the rest. */
function byPoints(points: Record<string, number>, seated: string[]): Awards {
  const ranked = rankAwards(Object.fromEntries(seated.filter((p) => has(points, p)).map((p) => [p, points[p]!])));
  return Object.fromEntries(seated.map((p) => [p, has(ranked, p) ? ranked[p]! : REST_POINTS]));
}

/** Teams are ranked by team score, and every seated teammate gets the team's place points. */
function byTeams(teams: string[][], scores: number[], seated: string[]): Awards {
  const live = teams.map((_, i) => i).filter((i) => teams[i]!.some((p) => seated.includes(p)));
  const ranked = rankAwards(Object.fromEntries(live.map((i) => [String(i), scores[i] ?? 0])));
  const out: Awards = Object.fromEntries(seated.map((p) => [p, REST_POINTS]));
  for (const i of live) for (const p of teams[i]!) if (seated.includes(p)) out[p] = ranked[String(i)]!;
  return out;
}

type VerdictLike = { teams: { name?: string; player?: string; score: number }[] };

/**
 * Tournament points for a finished game, for the names in `seated` (those not left when it ended).
 * `null` means no result and no points. Draft games are scored by the judge's `verdict`; without one everyone gets the rest.
 */
export function awardsFor(setup: GameSetup, state: GameState, seated: string[], verdict?: VerdictLike | null): Awards | null {
  if (!seated.length) return null;
  const f = setup.format;
  const s = state as unknown as Record<string, unknown>;
  const points = (): Record<string, number> => (s.points as Record<string, number> | undefined) ?? {};
  const sumOf = (team: string[]) => team.reduce((n, p) => n + (has(points(), p) ? points()[p]! : 0), 0);

  switch (f) {
    case "insync":
      // Per-player games rank like any other party game; older co-operative games give everyone the same.
      return s.points ? byPoints(points(), seated) : Object.fromEntries(seated.map((p) => [p, COOP_POINTS]));
    case "mafia": {
      const m = state as unknown as MafiaState;
      if (!m.winner) return null;
      return Object.fromEntries(seated.map((p) => [p, (m.roles[p] === "mafia") === (m.winner === "mafia") ? PLACE_POINTS[0]! : REST_POINTS]));
    }
    case "vowelplay": {
      const v = state as unknown as VPState;
      if (v.mode === "duel") {
        const won = vowelWinners(v);
        const draw = won.length !== 1;
        return Object.fromEntries(seated.map((p) => [p, draw ? DRAW_POINTS : won.includes(p) ? PLACE_POINTS[0]! : REST_POINTS]));
      }
      return byPoints(points(), seated); // forfeit only ever happens in a duel (settle), so there is none to honour here
    }
    case "partytrivia": {
      const t = state as unknown as PTState;
      if (t.teams && t.teams.length >= 2) return byTeams(t.teams, t.teamPoints, seated);
      return byPoints(points(), seated);
    }
    case "vote":
    case "imposter":
    case "vowelparty":
    case "pecking":
    case "sayless": {
      // Say Less plays teams only when every team has 2+ players, so its own state says whether teams played.
      const teams = setup.format === "sayless" ? (state as SLState).teams ?? null : teamsFor(setup, setup.players);
      if (teams) return byTeams(teams, teams.map(sumOf), seated);
      return byPoints(points(), seated);
    }
    case "npat": {
      // NPAT's own state has the teams it played and their scores. A team scores a shared answer once, so summing its
      // members' points (each teammate gets the full points) would rank teams differently from the game. The dig keeps
      // the same `teams`, `teamPoints` and `points`, so both styles rank alike.
      const t = state as unknown as NPState | DigState;
      if (t.teams) return byTeams(t.teams, t.teamPoints, seated);
      return byPoints(points(), seated);
    }
    case "tallorder": {
      // Teams that dropped out are empty. One team alone plays against the rounds: it wins or it doesn't.
      const t = state as unknown as TallState, live = t.teams.map((_, i) => i).filter((i) => t.teams[i]!.length > 0);
      if (t.duo) return Object.fromEntries(seated.map((p) => [p, t.won.length && t.players.includes(p) ? COOP_POINTS : REST_POINTS]));
      return byTeams(live.map((i) => t.teams[i]!), live.map((i) => t.teamPoints[i]!), seated);
    }
    case "dodge":
    case "toprung":
    case "degrees":
    case "turncoat":
    case "punchline":
    case "bluff":
    case "mindlink": // a tournament slot always plays points mode
    case "jeopardy":
    case "feud":
      return byPoints(points(), seated);
    default: {
      // Drafts: the judge names each team after its player.
      const scores: Record<string, number> = {};
      for (const t of verdict?.teams ?? []) {
        const who = t.player ?? t.name;
        if (who !== undefined && seated.includes(who) && typeof t.score === "number" && !has(scores, who)) scores[who] = t.score;
      }
      if (!Object.keys(scores).length) return Object.fromEntries(seated.map((p) => [p, REST_POINTS]));
      const ranked = rankAwards(scores);
      return Object.fromEntries(seated.map((p) => [p, has(ranked, p) ? ranked[p]! : REST_POINTS]));
    }
  }
}

/** Records a finished game and moves on. `awards` null (no result) changes no totals. */
export function addGame(t: Tournament, format: FormatId, title: string, awards: Awards | null): Tournament {
  const totals = { ...t.totals };
  for (const [p, n] of Object.entries(awards ?? {})) totals[p] = (has(totals, p) ? totals[p]! : 0) + n;
  const index = t.index + 1;
  return { ...t, index, games: [...t.games, { format, title, awards }], totals, done: index >= t.plan.length };
}

/** Best first; ties share a rank. Everyone present is listed (0 if new), and players who left stay listed as `left`. */
/** Cut players are listed after the finalists, the latest cut first; `cut` says after which game. */
export function standings(t: Tournament, present: string[]): { name: string; total: number; last: number; left: boolean; rank: number; cut?: number }[] {
  const lastAwards = t.games[t.games.length - 1]?.awards ?? {};
  const names = [...present, ...Object.keys(t.totals).filter((n) => !present.includes(n))];
  const rows = names.map((name) => ({
    name,
    total: has(t.totals, name) ? t.totals[name]! : 0,
    last: has(lastAwards, name) ? lastAwards[name]! : 0,
    left: !present.includes(name),
  }));
  const cutAt = (n: string) => (t.out ?? []).find((o) => o.name === n)?.after;
  const finalists = rows.filter((r) => cutAt(r.name) == null);
  const ranked = finalists
    .map((r) => ({ ...r, rank: 1 + finalists.filter((o) => o.total > r.total).length }))
    .sort((a, b) => b.total - a.total || Number(a.left) - Number(b.left));
  const cut = rows
    .filter((r) => cutAt(r.name) != null)
    .sort((a, b) => cutAt(b.name)! - cutAt(a.name)! || b.total - a.total)
    .map((r, i) => ({ ...r, rank: finalists.length + 1 + i, cut: cutAt(r.name)! }));
  return [...ranked, ...cut];
}
