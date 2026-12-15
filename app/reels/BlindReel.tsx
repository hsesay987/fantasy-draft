"use client";

// Blind Rank's reels. The Film it button sits in the game; the filming screen itself is held by the solo game wrapper
// (BlindFilmHost), so it keeps recording through the end of the game into the results. Make a replay video sits on the results.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Video } from "lucide-react";
import * as B from "../topicDraft/formats/blind";
import type { Item } from "../topicDraft/types";
import { blindLayout } from "./filters/blind";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { recentBlind, rememberBlind } from "./recent";
import { useReelItems } from "./useReelItems";

type ById = (id: string) => Item | undefined;

/** Reels are for one player on their own phone: no rooms, no AI turns in between. */
export const reelable = (s: B.BlindState, online: boolean) => !online && s.players.length === 1;

// Whether the filming screen is open: set by the button in the game, read by the host above it.
let filming = false;
const listeners = new Set<() => void>();
const setFilming = (v: boolean) => { filming = v; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const buttonClass = "inline-flex items-center gap-2 rounded-xl border border-secondary/50 bg-secondary/15 px-4 py-2 text-sm font-semibold text-secondary hover:bg-secondary/25";

const truthOf = (s: B.BlindState, byId: ById) => B.trueOrder(s.queue.map(byId).filter((i): i is Item => !!i), s.weights);

/** The button, shown before the first placement only: a reel films the whole game. */
export function FilmBlindButton({ s }: { s: B.BlindState }) {
  const able = useCanMakeReels();
  if (!able || s.turn > 0) return null;
  return <button type="button" className={buttonClass} onClick={() => setFilming(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>;
}

/** Keeps the replay timeline and, once Film it is tapped, the filming screen. Mounted by the solo game for Blind Rank. */
export function BlindFilmHost({ s, byId, onPlace }: { s: B.BlindState; byId: ById; onPlace: (rank: number) => void }) {
  const open = useSyncExternalStore(subscribe, () => filming, () => false);
  useEffect(() => rememberBlind(s), [s]);
  useEffect(() => () => setFilming(false), []);
  const item = useReelItems(s.queue, byId);
  if (!open || !reelable(s, false)) return null;
  return (
    <ReelStage mode="film" game="blind" state={s} done={s.done} layout={(x) => blindLayout(x, item, x.done ? truthOf(x, byId) : undefined)}
      onTap={(id) => { if (id.startsWith("slot:")) onPlace(Number(id.slice(5))); }} onClose={() => setFilming(false)} />
  );
}

export function ReplayBlind({ byId }: { byId: ById }) {
  const [open, setOpen] = useState(false);
  const able = useCanMakeReels();
  const timeline = recentBlind();
  const last = timeline[timeline.length - 1]?.state;
  const item = useReelItems(last?.queue ?? [], byId);
  if (!able || !last?.done) return null;
  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)}><Video className="h-4 w-4" aria-hidden /> Make a replay video</button>
      {open && <ReelStage mode="replay" game="blind" timeline={timeline} layout={(x) => blindLayout(x, item, x.done ? truthOf(x, byId) : undefined)} onClose={() => setOpen(false)} />}
    </>
  );
}
