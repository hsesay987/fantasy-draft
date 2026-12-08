"use client";

import { useEffect, useState } from "react";
import { GameTile } from "../components/ui";
import { playedOn, todayKey, type Played } from "../lib/daily";
import { DAILY_ENTRIES } from "../lib/dailyGames";
import { LIBRARY, kindMeta } from "../play/library";

/** Today's puzzles. Ones you already played today show where you got to. */
export function DailyList() {
  const [done, setDone] = useState<Record<string, Played | null>>({});
  useEffect(() => {
    const day = todayKey();
    // Read after mount: the results live in this browser's storage, which the server cannot see.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDone(Object.fromEntries(DAILY_ENTRIES.filter((e) => e.kind === "server").map((e) => [e.id, playedOn(e.id as never, day)])));
  }, []);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {DAILY_ENTRIES.map((d) => {
        const g = LIBRARY.find((x) => x.id === d.libraryId);
        const p = done[d.id];
        const meta = d.kind === "topic" ? "A new puzzle every day for each topic" : p ? `Today: ${p.score} · ${p.checkpoint}` : "New puzzle today";
        return (
          <GameTile key={d.id} title={d.title} blurb={g?.tagline} icon={g?.icon} tint={g ? kindMeta(g.kind).tint : undefined}
            badge={p ? "Played" : undefined} meta={meta} href={d.href} />
        );
      })}
    </div>
  );
}
