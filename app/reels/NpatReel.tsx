"use client";

// NPAT's daily dig as a reel. The Film it button sits on the intro screen; the filming screen (FilmNpat) is rendered at
// the same spot in the intro, the dig and the end screen, so it records from Start into the final depth. The answer box,
// Start and Lock in sit under the video, which the recording leaves out.
import { useEffect } from "react";
import { Video } from "lucide-react";
import { npatLayout, type NpatReelView } from "./filters/npat";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming, useSoloFilming } from "./soloFilm";

export function FilmNpatButton() {
  const able = useCanMakeReels();
  if (!able) return null;
  return <button type="button" className="px-btn no-underline inline-flex items-center gap-2" onClick={() => setSoloFilming(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>;
}

const btn = "min-h-11 rounded-lg px-4 text-sm font-semibold";

export function FilmNpat({ view, onStart, onType, onLock, locked }: { view: NpatReelView; onStart: () => void; onType: (t: string) => void; onLock: () => void; locked: boolean }) {
  const open = useSoloFilming();
  useEffect(() => () => setSoloFilming(false), []);
  if (!open) return null;
  const controls = view.phase === "intro" ? (
    <button type="button" onClick={onStart} className={`${btn} w-full bg-white text-black`}>Start</button>
  ) : view.phase === "ask" ? (
    <div className="flex gap-2">
      <input className="min-h-11 w-full min-w-0 rounded-lg bg-white px-3 text-base text-black" placeholder={`${view.letter}…`} value={view.typed} disabled={locked} autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false}
        aria-label={`${view.category} starting with ${view.letter}`} onChange={(e) => onType(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onLock()} />
      <button type="button" disabled={locked} onClick={onLock} className={`${btn} shrink-0 bg-white text-black disabled:opacity-50`}>Lock in</button>
    </div>
  ) : undefined;
  return <ReelStage game="npat" state={view} done={view.phase === "end"} layout={npatLayout} onTap={() => {}} controls={controls} onClose={() => setSoloFilming(false)} />;
}
