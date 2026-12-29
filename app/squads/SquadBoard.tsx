"use client";

// Leaderboards for a squad, or for you and your friends (no squadId): today's daily puzzles and the week, each game, each topic inside a game, and your ranks.
import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Chip } from "../components/ui";
import { gameName } from "../lib/gameName";
import { friendsApi } from "../lib/friendsApi";
import { groupsApi, type Board, type BoardPeriod, type BoardRank } from "../lib/groupsApi";
import { CATEGORIES } from "../play/categories";
import type { FormatId } from "../play/types";

const PERIODS: { id: BoardPeriod; label: string }[] = [{ id: "week", label: "This week" }, { id: "month", label: "This month" }, { id: "all", label: "All time" }];
const OWN_NAMES: Record<string, string> = { pinpoint: "Pinpoint", thread: "Common Thread", chain: "Six Degrees" };
const titleOf = (game: string) => OWN_NAMES[game] ?? gameName(game);
type TitleOf = typeof import("../play/topicOptions").topicTitle;
/** `title` knows every game's topics and decks but brings the catalogs with it, so it loads after the page. */
function topicOf(game: string, pool: string, title: TitleOf | null) {
  const plain = CATEGORIES.find((c) => c.id === pool)?.title ?? pool;
  if (game in OWN_NAMES || !title) return plain;
  try { return title(game as FormatId, [pool]) ?? pool; } catch { return pool; }
}

function Table({ rows }: { rows: BoardRank[] }) {
  const scored = rows.some((r) => r.avg != null);
  const won = rows.some((r) => r.wins > 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[18rem] text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th className="w-10 py-2 font-normal">#</th><th className="py-2 font-normal">Player</th><th className="py-2 text-right font-normal">Played</th>
            {won && <th className="py-2 text-right font-normal">Wins</th>}
            {scored && <th className="py-2 text-right font-normal">Best</th>}
            {scored && <th className="py-2 text-right font-normal">Avg</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className={`border-t border-white/10 ${r.me ? "bg-primary/15" : ""}`}>
              <td className="py-2 font-semibold tabular-nums">{r.rank}</td>
              <td className="break-words py-2">{r.name}{r.me && <span className="text-muted-foreground"> (you)</span>}</td>
              <td className="py-2 text-right tabular-nums">{r.played}</td>
              {won && <td className="py-2 text-right tabular-nums">{r.wins}</td>}
              {scored && <td className="py-2 text-right tabular-nums">{r.best ?? "–"}</td>}
              {scored && <td className="py-2 text-right tabular-nums">{r.avg ?? "–"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SquadBoard({ token, id }: { token: string; id?: string }) {
  const who = id ? "in the squad" : "among your friends";
  const [tab, setTab] = useState<"games" | "daily">("games");
  const [period, setPeriod] = useState<BoardPeriod>("month");
  const [board, setBoard] = useState<Board | null>(null);
  const [game, setGame] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>(null);

  const [title, setTitle] = useState<TitleOf | null>(null);
  const hasTopics = !!board?.games.some((g) => g.topics.length);
  useEffect(() => {
    if (hasTopics) import("../play/topicOptions").then((m) => setTitle(() => m.topicTitle), () => { /* the plain titles stay */ });
  }, [hasTopics]);

  useEffect(() => {
    let live = true;
    (id ? groupsApi.board(token, id, period) : friendsApi.board(token, period)).then((r) => live && setBoard(r.ok ? r.data.board : null));
    return () => { live = false; };
  }, [token, id, period]);

  const current = board?.games.find((g) => g.game === game) ?? board?.games[0] ?? null;
  const rows = current ? (topic ? current.topics.find((t) => t.pool === topic)?.rows ?? current.rows : current.rows) : [];
  const pick = (g: string) => { setGame(g); setTopic(null); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Leaderboard">
        <Chip selected={tab === "games"} onClick={() => setTab("games")}>Games</Chip>
        <Chip selected={tab === "daily"} onClick={() => setTab("daily")}>Daily puzzles</Chip>
      </div>

      {board == null ? <p className="text-muted-foreground">Loading…</p> : tab === "daily" ? (
        board.daily.games.length === 0 && board.daily.week.length === 0 ? (
          <p className="text-muted-foreground">Nobody {who} has played a daily puzzle this week.</p>
        ) : (
          <div className="space-y-4">
            {board.daily.games.map((g) => (
              <div key={g.game} className="space-y-1">
                <h3 className="text-base">Today: {gameName(`daily:${g.game}`)}</h3>
                <ol className="space-y-1 text-sm">
                  {g.rows.map((r) => <li key={r.name} className={`flex gap-3 rounded-lg px-2 py-1 ${r.me ? "bg-primary/15" : ""}`}><b className="w-6 tabular-nums">{r.rank}</b><span className="min-w-0 flex-1 break-words">{r.name}</span><span className="tabular-nums">{r.score}%</span></li>)}
                </ol>
              </div>
            ))}
            {board.daily.week.length > 0 && (
              <div className="space-y-1">
                <h3 className="text-base">This week, every daily</h3>
                <p className="text-sm text-muted-foreground">Points are each day&apos;s score added up, 100 for a perfect day in one puzzle.</p>
                <ol className="space-y-1 text-sm">
                  {board.daily.week.map((r) => <li key={r.name} className={`flex gap-3 rounded-lg px-2 py-1 ${r.me ? "bg-primary/15" : ""}`}><b className="w-6 tabular-nums">{r.rank}</b><span className="min-w-0 flex-1 break-words">{r.name}</span><span className="tabular-nums">{r.points} pts · {r.days} {r.days === 1 ? "day" : "days"}</span></li>)}
                </ol>
              </div>
            )}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Period">
            {PERIODS.map((p) => <Chip key={p.id} selected={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</Chip>)}
          </div>
          {board.mine.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Trophy className="h-4 w-4" aria-hidden /> Your ranks</p>
              <div className="flex flex-wrap gap-2">
                {board.mine.map((m) => (
                  <button key={m.game} type="button" onClick={() => pick(m.game)} className="min-h-10 rounded-full border border-white/10 bg-white/5 px-3 text-sm hover:bg-white/10">
                    <b>#{m.rank}</b> of {m.of} in {titleOf(m.game)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!current ? (
            <p className="text-muted-foreground">No games {period === "all" ? "yet" : period === "week" ? "this week" : "this month"}. Games {id ? "squad members" : "you and your friends"} finish while signed in show up here, in rooms together or on their own.</p>
          ) : (
            <>
              <label className="block space-y-1 text-sm">
                <span className="text-muted-foreground">Game</span>
                <select className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3" value={current.game} onChange={(e) => pick(e.target.value)}>
                  {board.games.map((g) => <option key={g.game} value={g.game}>{titleOf(g.game)} ({g.plays} {g.plays === 1 ? "game" : "games"})</option>)}
                </select>
              </label>
              {current.topics.length > 0 && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Topic">
                  <Chip selected={!topic} onClick={() => setTopic(null)}>All topics</Chip>
                  {current.topics.map((t) => <Chip key={t.pool} selected={topic === t.pool} onClick={() => setTopic(t.pool)}>{topicOf(current.game, t.pool, title)}</Chip>)}
                </div>
              )}
              <Table rows={rows} />
              <p className="text-xs text-muted-foreground">Ranked by wins, then average score, then games played. Scores are out of 100.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
