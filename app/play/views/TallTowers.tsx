"use client";

// The towers: one a team, a floor for each point, with the finish line at the target. At a reveal, new floors drop in and
// lost ones fall off.
import { TARGET, type TallView } from "../../topicDraft/formats/tallorder";
import { TEAM_COLORS } from "../teamMoves";
import { floorsOf, pairName } from "./tallBoard";

export function TallTowers({ s, mine }: { s: TallView; mine: number | null }) {
  const last = s.phase === "reveal" ? s.history[s.history.length - 1] : undefined;
  return (
    <section className="to-site" aria-label="Towers">
      <div className="to-sky">
        <p className="to-line" style={{ bottom: `calc(${TARGET} * var(--floor))` }} aria-hidden><span>{TARGET}</span></p>
        <ol>
          {s.teams.map((team, t) => {
            if (s.out.includes(t)) return null;
            const change = last?.plays.find((p) => p.team === t)?.change ?? 0, height = s.teamPoints[t]!;
            return (
              <li key={t} className={`${mine === t ? "me" : ""} ${s.won.includes(t) ? "won" : ""}`} style={{ "--team": TEAM_COLORS[t] } as React.CSSProperties}>
                <b>{height}{change !== 0 && <span className={change > 0 ? "up" : "down"}> {change > 0 ? `+${change}` : `−${-change}`}</span>}<span className="sr-only"> floors</span></b>
                <div className="to-tower" key={`${s.round}.${s.phase === "reveal"}`} aria-hidden>
                  {floorsOf(height, change).map((kind, i) => <i key={i} className={kind} style={kind ? { animationDelay: `${(kind === "new" ? i - (height - change) : height - change - 1 - i) * 90}ms` } : undefined} />)}
                </div>
                <span className="who">{pairName(team)}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
