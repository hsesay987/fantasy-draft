"use client";

// Pinpoint's reel: Film it before the first guess. The filter shows the game over the camera; guesses are typed in a box
// under the video, which the recording leaves out.
import { useState } from "react";
import { Video } from "lucide-react";
import type { Item } from "../topicDraft/types";
import { pinpointLayout, type PinpointView } from "./filters/pinpoint";
import { ReelStage, useCanMakeReels } from "./ReelStage";

const buttonClass = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-secondary/50 bg-secondary/15 px-4 text-sm font-semibold text-secondary hover:bg-secondary/25";

type Props = {
  view: PinpointView;
  /** True while nothing has been guessed: a reel films the whole game. */
  fresh: boolean;
  text: string;
  onText: (t: string) => void;
  onEnter: () => void;
  matches: Item[];
  onPick: (item: Item) => void;
  /** Told when the reel opens and closes: it covers the page, so the airstrike is skipped meanwhile. */
  onFilming: (on: boolean) => void;
};

export function FilmPinpoint({ view, fresh, text, onText, onEnter, matches, onPick, onFilming }: Props) {
  const able = useCanMakeReels();
  const [open, set] = useState(false);
  const setOpen = (on: boolean) => { set(on); onFilming(on); };
  if (!able || (!open && !fresh)) return null;
  const box = !view.over && (
    <div className="grid gap-1">
      <input className="min-h-11 w-full rounded-lg bg-white px-3 text-base text-black" placeholder="Type a name" value={text} autoComplete="off" aria-label="Guess"
        onChange={(e) => onText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter()} />
      {matches.slice(0, 4).map((i) => (
        <button key={i.id} type="button" onClick={() => onPick(i)} className="min-h-10 truncate rounded-lg bg-white/15 px-3 text-left text-sm text-white">{i.name}</button>
      ))}
    </div>
  );
  return (
    <>
      {fresh && <button type="button" className={buttonClass} onClick={() => setOpen(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>}
      {open && <ReelStage game="pinpoint" state={view} done={view.over} layout={pinpointLayout} onTap={() => {}} controls={box || undefined} onClose={() => setOpen(false)} />}
    </>
  );
}
