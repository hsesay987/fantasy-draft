"use client";

// Summit's reel (the trivia board, solo: Daily Summit and solo trivia). The Film it button sits in the game; the filming
// screen is held above it (SummitFilmHost), so it keeps recording through the last answer into the end card.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Video } from "lucide-react";
import * as J from "../topicDraft/formats/jeopardy";
import { summitLayout } from "./filters/summit";
import { ReelStage, useCanMakeReels } from "./ReelStage";

/** One player on their own phone, no rivals taking turns in between. */
export const summitReelable = (s: J.JeopardyState, online: boolean) => !online && s.players.length === 1;

let filming = false;
const listeners = new Set<() => void>();
const setFilming = (v: boolean) => { filming = v; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Whether the filming screen is open, so a page can hold back anything that would unmount it (the Daily's results). */
export const useSummitFilming = () => useSyncExternalStore(subscribe, () => filming, () => false);

const buttonClass = "px-btn no-underline inline-flex items-center gap-2";

/** Shown before the first clue is picked: a reel films the whole climb. */
export function FilmSummitButton({ s, online }: { s: J.JeopardyState; online: boolean }) {
  const able = useCanMakeReels();
  if (!able || !summitReelable(s, online) || s.resolved > 0 || s.active != null) return null;
  return <button type="button" className={buttonClass} onClick={() => setFilming(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>;
}

export function SummitFilmHost({ s, onChoose, onAnswer }: { s: J.JeopardyState; onChoose: (cell: number) => void; onAnswer: (choice: string) => void }) {
  const open = useSyncExternalStore(subscribe, () => filming, () => false);
  useEffect(() => () => setFilming(false), []);
  const [seen, setSeen] = useState(0);
  if (!open || !summitReelable(s, false)) return null;
  return (
    <ReelStage game="summit" state={{ s, seen }} done={s.done} layout={summitLayout} onClose={() => setFilming(false)}
      onTap={(id) => {
        if (id === "continue") return setSeen(s.resolved);
        if (id.startsWith("cell:")) return onChoose(Number(id.slice(5)));
        const c = s.active != null ? s.cells[s.active] : null;
        const o = id.startsWith("opt:") ? c?.options[Number(id.slice(4))] : undefined;
        if (o) onAnswer(o);
      }} />
  );
}
