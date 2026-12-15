"use client";

// The draft team card reel: a short clip filmed on the results screen of a draft (Snake, Spin, Auction). Drafts run
// longer than a reel, so this films the payoff instead: the player's reaction as their picks drop in and the score lands.
import { useEffect, useState } from "react";
import { Video } from "lucide-react";
import { draftCardLayout, draftCardTimes, type DraftCardResult } from "./filters/draftCard";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { useReelItems } from "./useReelItems";

type Pick = { name: string; q?: string };

/** Film it plus the filming screen. `picks` are the filming player's, in draft order. */
export function FilmDraftCard({ title, me, picks, result }: { title: string; me: string; picks: Pick[]; result: DraftCardResult }) {
  const able = useCanMakeReels();
  const [open, setOpen] = useState(false);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const names = picks.map((p) => p.name);
  const item = useReelItems(names, (name) => picks.find((p) => p.name === name));

  // A clock for the reveal, from when recording starts.
  useEffect(() => {
    if (openAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [openAt]);

  if (!able || !picks.length) return null;
  const times = draftCardTimes(picks.length);
  const ms = openAt === null ? 0 : Math.max(0, now - openAt);
  return (
    <>
      <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-secondary/50 bg-secondary/15 px-4 py-2 text-sm font-semibold text-secondary hover:bg-secondary/25"
        onClick={() => { setOpenAt(null); setOpen(true); }}>
        <Video className="h-4 w-4" aria-hidden /> Film your team
      </button>
      {open && (
        <ReelStage game="draftcard" done={openAt !== null && ms >= times.doneAt} layout={draftCardLayout} onLive={() => { const t = Date.now(); setNow(t); setOpenAt(t); }}
          state={{ title, me, picks: names.map((n) => item(n) ?? { name: n, src: null }), shown: times.shownAt(ms), result: ms >= times.scoreAt ? result : null }}
          onTap={() => {}} onClose={() => { setOpen(false); setOpenAt(null); }} />
      )}
    </>
  );
}
