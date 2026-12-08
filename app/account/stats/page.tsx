"use client";

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { PageHeader, PageShell } from "../../components/ui";
import { SignInGate } from "../../components/SignInGate";
import { useAuth } from "../../hooks/useAuth";
import { formatMeta } from "../../play/formats";
import { DAILY_TITLES, isDailyGame } from "../../lib/daily";
import { CATEGORIES } from "../../play/categories";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Totals = { game: string; played: number; wins: number; losses: number; best: number | null; average: number | null; last: string };

/** "daily:summit" → "Daily Summit", "pinpoint:films" → "Pinpoint · Films", "snake" → "Snake Draft". */
function gameName(id: string): string {
  const [kind, rest] = id.split(":");
  if (kind === "daily" && rest && isDailyGame(rest)) return `Daily ${DAILY_TITLES[rest]}`;
  if ((kind === "pinpoint" || kind === "thread") && rest) return `${kind === "pinpoint" ? "Pinpoint" : "Common Thread"} · ${CATEGORIES.find((c) => c.id === rest)?.title ?? rest}`;
  return formatMeta(id as never)?.title ?? id;
}
const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);

/** A signed-in player's record across every game they finished. */
export default function StatsPage() {
  const { token } = useAuth();
  const [rows, setRows] = useState<Totals[] | null>(null);
  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/stats/me`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => (r.ok ? r.json() : { totals: [] })).then((d) => setRows(d.totals ?? [])).catch(() => setRows([]));
  }, [token]);

  return (
    <PageShell width="lg" className="space-y-6">
      <PageHeader title="Your stats" subtitle="Every game you finish while signed in: solo, against the AI, in rooms and the dailies." icon={BarChart3} back={{ href: "/account", label: "Account" }} />
      {!token ? <SignInGate what="keep your game stats" /> : rows === null ? <p className="text-muted-foreground">Loading…</p> : !rows.length ? (
        <p className="text-muted-foreground">No games yet. Finish one and it shows up here.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="py-2 pr-3">Game</th><th className="pr-3">Played</th><th className="pr-3">Won</th><th className="pr-3">Lost</th><th className="pr-3">Best</th><th>Average</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.game} className="border-t border-white/10">
                  <td className="py-2 pr-3 font-semibold">{gameName(r.game)}</td><td className="pr-3">{r.played}</td><td className="pr-3">{r.wins || "–"}</td><td className="pr-3">{r.losses || "–"}</td><td className="pr-3">{pct(r.best)}</td><td>{pct(r.average)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageShell>
  );
}
