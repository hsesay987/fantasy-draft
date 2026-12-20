"use client";

import { useEffect, useState } from "react";
import { identityHeaders } from "../lib/plan";
import { voterId } from "../lib/triviaRate";
import type { Stats } from "../lib/daily";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const SENT = (game: string, day: string) => `toppic:daily-sent:${game}:${day}`;

/**
 * How a finished browser-built daily (Pinpoint, Common Thread, Daisy Chain) compares with everyone else's today. The first view
 * sends the result (once per day per browser; it also lands in a signed-in player's history), later views just read
 * the day's stats. `score` is 0 to 1; `detail` goes with the result, for a game the server scores itself.
 */
export function DailyCompare({ game, day, score, unit, detail }: { game: string; day: string; score: number; unit: string; detail?: unknown }) {
  const extra = detail === undefined ? "" : JSON.stringify(detail);
  const [stats, setStats] = useState<Stats | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const run = async () => {
      let sent = false;
      try { sent = !!localStorage.getItem(SENT(game, day)); } catch { /* storage unavailable */ }
      try {
        const res = sent
          ? await fetch(`${API_URL}/daily/${game}/stats?day=${day}&score=${score}`)
          : await fetch(`${API_URL}/daily/${game}/result`, { method: "POST", headers: { "Content-Type": "application/json", ...identityHeaders() }, body: JSON.stringify({ player: voterId(), day, score, ...(extra ? { detail: JSON.parse(extra) } : {}) }) });
        const d = res.ok ? await res.json() : null;
        if (!sent && res.ok) try { localStorage.setItem(SENT(game, day), "1"); } catch { /* storage unavailable */ }
        if (live) setStats(d?.stats ?? null);
      } catch {
        if (live) setStats(null);
      }
    };
    void run();
    return () => { live = false; };
  }, [game, day, score, extra]);

  if (stats === undefined) return <p className="text-sm text-muted-foreground">Comparing with everyone today…</p>;
  if (!stats) return null;
  const tallest = Math.max(1, ...stats.buckets);
  const mine = Math.min(9, Math.floor(score * 10));
  return (
    <div className="space-y-2">
      <p className="text-sm">
        {stats.players > 1 && stats.percentile != null
          ? <>You did better than <b>{stats.percentile}%</b> of the {stats.players} players today.</>
          : "You are one of the first to play today. Check back later to see how you compare."}
      </p>
      {stats.players > 1 && (
        <div className="flex h-12 items-end gap-1" aria-label={`How everyone scored today, by ${unit}`}>
          {stats.buckets.map((n, i) => (
            <div key={i} className={`flex-1 rounded-t ${i === mine ? "bg-secondary" : "bg-white/15"}`} style={{ height: `${Math.max(6, (n / tallest) * 100)}%` }} title={`${n} players`} />
          ))}
        </div>
      )}
      {stats.players > 1 && <p className="text-xs text-muted-foreground">Average today: {Math.round(stats.average * 100)}% · best: {Math.round(stats.best * 100)}% ({unit})</p>}
    </div>
  );
}
