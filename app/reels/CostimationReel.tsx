"use client";

// Costimation's reel: Film it before the first product. The filter shows the product and the guess over the camera; the
// wheel, the price box and the buttons sit under the video, which the recording leaves out.
import { useState } from "react";
import { Video } from "lucide-react";
import { costimationLayout, type CostView } from "./filters/costimation";
import { ReelStage, useCanMakeReels } from "./ReelStage";

type Props = {
  view: CostView;
  /** True before the first guess: a reel films the whole game. */
  fresh: boolean;
  canSpin: boolean;
  onSpin: () => void;
  onGuess: (t: string) => void;
  onLock: () => void;
  canHint: boolean;
  onHint: () => void;
  /** Set between rounds; left out after the last one. */
  onNext?: () => void;
};

const btn = "min-h-11 rounded-lg px-4 text-sm font-semibold";

export function FilmCostimation({ view, fresh, canSpin, onSpin, onGuess, onLock, canHint, onHint, onNext }: Props) {
  const able = useCanMakeReels();
  const [open, setOpen] = useState(false);
  if (!able || (!open && !fresh)) return null;
  const guessing = !!view.product && !view.result;
  const controls = (
    <div className="grid gap-2">
      {canSpin && <button type="button" onClick={onSpin} className={`${btn} bg-[var(--px-gold,#ffd23f)] text-black`}>Spin</button>}
      {guessing && (
        <div className="flex gap-2">
          <input className="min-h-11 w-full min-w-0 rounded-lg bg-white px-3 text-base text-black" type="number" min={0} step="any" inputMode="decimal" placeholder={`Price in ${view.product!.currency}`}
            value={view.guess} aria-label="Your guess" onChange={(e) => onGuess(e.target.value)} onKeyDown={(e) => e.key === "Enter" && view.guess && onLock()} />
          <button type="button" disabled={!view.guess} onClick={onLock} className={`${btn} bg-white text-black disabled:opacity-50`}>Lock in</button>
          <button type="button" disabled={!canHint} onClick={onHint} className={`${btn} bg-white/15 text-white disabled:opacity-50`}>Hint</button>
        </div>
      )}
      {view.result && onNext && <button type="button" onClick={onNext} className={`${btn} bg-white text-black`}>Next</button>}
    </div>
  );
  return (
    <>
      {fresh && !open && <button type="button" className="px-btn no-underline inline-flex items-center gap-2" onClick={() => setOpen(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>}
      {open && <ReelStage game="costimation" state={view} done={view.done} layout={costimationLayout} onTap={() => {}} controls={controls} onClose={() => setOpen(false)} />}
    </>
  );
}
