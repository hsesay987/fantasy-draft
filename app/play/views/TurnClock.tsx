"use client";

import { useEffect, useState } from "react";

/**
 * Online pick timer for the draft views: counts down to `deadline` on the server's game clock (`offset` is server
 * minus device). The server makes the move at zero; this only shows the time left.
 */
export function TurnClock({ deadline, offset, total, paused }: { deadline: number; offset: number; total: number; paused?: boolean }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(id);
  }, [offset, paused]);
  const ms = Math.max(0, deadline - now);
  const left = Math.ceil(ms / 1000);
  const frac = total > 0 ? Math.min(1, ms / total) : 0;
  const low = left <= 5;
  return (
    <div role="timer" aria-label={`${left} seconds left`} className={`flex min-w-[64px] flex-col items-center gap-1 rounded-xl border px-3 py-1.5 ${low ? "border-accent text-accent" : "border-white/15 text-foreground"}`}>
      <span className="text-lg font-bold tabular-nums leading-none">{left}s</span>
      <span className="h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
        <span className={`block h-full ${low ? "bg-accent" : "bg-secondary"}`} style={{ width: `${frac * 100}%` }} />
      </span>
    </div>
  );
}

/** The deadline and length of the online pick timer for Positions (timer per role, one clock) and Blind Rank (per pick). */
export function pickClock(format: string, timerSeconds: number | null | undefined, roles: number, turnStartedAt: number | undefined): { deadline: number; total: number } | null {
  if (!timerSeconds || turnStartedAt == null) return null;
  const total = timerSeconds * 1000 * (format === "position" ? Math.max(1, roles) : 1);
  return { deadline: turnStartedAt + total, total };
}
