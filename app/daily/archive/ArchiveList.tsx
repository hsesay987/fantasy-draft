"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Lock } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { archiveDays, DAILY_GAMES, DAILY_TITLES, playedOn, todayKey, type DailyGame } from "../../lib/daily";
import { showLimit } from "../../lib/plan";
import { LIMITS, limitsFor, tierOf } from "../../topicDraft/plans";

/** Past days per daily. Free accounts open the last few days, Pro the whole archive, guests are asked to sign in. */
export function ArchiveList() {
  const { user } = useAuth();
  const tier = tierOf(user);
  const reach = limitsFor(tier).archiveDays;
  const [game, setGame] = useState<DailyGame>(DAILY_GAMES[0]!);
  const [days, setDays] = useState<string[]>([]);
  // The date comes from this browser's clock, so the list is built after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDays(archiveDays(todayKey())), []);

  const locked = (i: number) => i + 1 > reach;
  const why = tier === "guest" ? "Sign in to play past dailies" : `Free accounts can replay the last ${LIMITS.free.archiveDays} days. The full archive is part of Pro`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Daily game">
        {DAILY_GAMES.map((g) => (
          <button key={g} role="tab" aria-selected={g === game} onClick={() => setGame(g)}
            className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${g === game ? "border-secondary bg-secondary/20" : "border-white/10 bg-white/5"}`}>{DAILY_TITLES[g]}</button>
        ))}
      </div>
      {reach !== Infinity && <p className="text-sm text-muted-foreground">{why}.</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {days.map((d, i) => {
          const done = playedOn(game, d);
          const label = new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
          return (
            <li key={d}>
              {locked(i) ? (
                <button onClick={() => showLimit({ reason: why })} className="surface flex min-h-12 w-full items-center justify-between px-4 text-left text-muted-foreground">
                  <span>{label}</span><Lock className="h-4 w-4" aria-label="Locked" />
                </button>
              ) : (
                <Link href={`/daily/${game}?day=${d}`} className="surface flex min-h-12 items-center justify-between px-4 hover:bg-white/10">
                  <span>{label}</span>{done ? <span className="flex items-center gap-1 text-xs text-secondary"><Check className="h-4 w-4" aria-hidden /> Played</span> : <span className="text-xs text-muted-foreground">Play</span>}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
