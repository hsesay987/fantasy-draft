"use client";

import { useRef, useState } from "react";
import { Shuffle } from "lucide-react";
import { Button } from "../components/ui";
import { pairUp } from "../topicDraft/formats/tallorder";
import { newSeed } from "../topicDraft/rng";
import { shufflePairs, swapPartners, TEAM_COLORS, teamName, type TeamMap } from "./teamMoves";

/** Who plays with whom: tap two players and they trade places, so every team always has its two (or three). */
export function PartnerPicker({ players, map, onChange }: { players: string[]; map: TeamMap; onChange: (map: TeamMap) => void }) {
  const [held, setHeld] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const moving = held && players.includes(held) ? held : null; // they may have left since being tapped
  const tap = (p: string) => {
    setSaid(null);
    if (moving && moving !== p) {
      onChange(swapPartners(players, map, moving, p));
      setSaid(`${moving} and ${p} swapped.`);
      // The button moves to another team, which would drop keyboard focus.
      requestAnimationFrame(() => [...(box.current?.querySelectorAll("button") ?? [])].find((b) => b.dataset.player === p)?.focus());
    }
    setHeld(moving ? null : p);
  };
  return (
    <div ref={box} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground" role="status">{moving ? `Who should ${moving} swap with?` : said ? `${said} Tap two more to swap again.` : "Tap two players to swap them."}</p>
        <Button variant="ghost" onClick={() => { setHeld(null); setSaid("New partners."); onChange(shufflePairs(players, map, newSeed())); }}><Shuffle className="h-4 w-4" aria-hidden /> Shuffle</Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {pairUp(players, map).map((team, t) => (
          <section key={t} aria-label={`${teamName(t)} team`} className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><i className="h-3 w-3 shrink-0 rounded-sm" style={{ background: TEAM_COLORS[t] }} aria-hidden />{teamName(t)}</h4>
            <div className="flex flex-wrap gap-2">
              {team.map((p) => (
                <button key={p} type="button" data-player={p} aria-pressed={moving === p} onClick={() => tap(p)}
                  className={`min-h-11 max-w-full break-words rounded-lg border px-3 text-sm ${moving === p ? "border-primary bg-primary/25" : "border-white/10 bg-black/20 hover:bg-white/10"}`}>{p}</button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
