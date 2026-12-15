"use client";

// Summit's reel (the trivia board, solo: Daily Summit and solo trivia). The Film it button sits in the game; the filming
// screen is held above it (SummitFilmHost), so it keeps recording through the last answer into the end card.
import { useEffect, useState } from "react";
import { Video } from "lucide-react";
import * as J from "../topicDraft/formats/jeopardy";
import { summitLayout } from "./filters/summit";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming as setFilming, setSoloHolding, useSoloFilming } from "./soloFilm";

/** One person on their own phone: alone, or against AI rivals (`ais`) whose turns play out on the filter. */
export const summitReelable = (s: J.JeopardyState, online: boolean, ais: string[] = []) => !online && s.players.filter((p) => !ais.includes(p)).length === 1;
const meOf = (s: J.JeopardyState, ais: string[]) => s.players.find((p) => !ais.includes(p))!;


const buttonClass = "px-btn no-underline inline-flex items-center gap-2";

/** Shown before the first clue is picked: a reel films the whole climb. */
export function FilmSummitButton({ s, online, ais = [] }: { s: J.JeopardyState; online: boolean; ais?: string[] }) {
  const able = useCanMakeReels();
  if (!able || !summitReelable(s, online, ais) || s.resolved > 0 || s.active != null) return null;
  return <button type="button" className={buttonClass} onClick={() => setFilming(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>;
}

/** `onChoose` and `onAnswer` act for `me`, the person filming. */
export function SummitFilmHost({ s, ais = [], onChoose, onAnswer }: { s: J.JeopardyState; ais?: string[]; onChoose: (cell: number, me: string) => void; onAnswer: (choice: string, me: string) => void }) {
  const open = useSoloFilming();
  useEffect(() => () => { setFilming(false); setSoloHolding(false); }, []);
  const [seen, setSeen] = useState(0);
  const able = open && summitReelable(s, false, ais);
  // An answer on show (the player's or a rival's) holds the AI until Continue.
  const reviewing = able && !s.done && s.active == null && s.last != null && s.resolved > seen;
  useEffect(() => setSoloHolding(reviewing), [reviewing]);
  if (!able) return null;
  const me = meOf(s, ais);
  const onChooseMe = (cell: number) => onChoose(cell, me), onAnswerMe = (choice: string) => onAnswer(choice, me);
  return (
    <ReelStage game="summit" state={{ s, seen, me }} done={s.done} layout={summitLayout} onClose={() => setFilming(false)}
      onTap={(id) => {
        if (id === "continue") return setSeen(s.resolved);
        if (id.startsWith("cell:")) return onChooseMe(Number(id.slice(5)));
        const c = s.active != null ? s.cells[s.active] : null;
        const o = id.startsWith("opt:") ? c?.options[Number(id.slice(4))] : undefined;
        if (o) onAnswerMe(o);
      }} />
  );
}
