"use client";

// Hot Air's reel (the survey game, solo: Daily Hot Air and solo trivia). Film it before the first answer. The filming
// screen is held above the game (HotAirFilmHost) so it records through the last round; answers are typed in a box under
// the video, which the recording leaves out, and Continue after a round is tapped on the filter.
import { useEffect, useMemo, useState } from "react";
import { Video } from "lucide-react";
import * as FD from "../topicDraft/formats/feud";
import { surveysFor } from "../topicDraft/trivia";
import type { MoveResult } from "../play/useGame";
import { hotairLayout } from "./filters/hotair";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming, useSoloFilming } from "./soloFilm";

/** One player on their own phone, no rivals taking turns in between. */
export const hotairReelable = (s: FD.FeudState, online: boolean) => !online && s.players.length === 1;

/** Shown before the first answer: a reel films every round. */
export function FilmHotAirButton({ s, online }: { s: FD.FeudState; online: boolean }) {
  const able = useCanMakeReels();
  const r = s.rounds[s.round];
  if (!able || !hotairReelable(s, online) || s.round > 0 || !r || Object.keys(r.found).length + r.wrong.length > 0) return null;
  return <button type="button" className="px-btn no-underline inline-flex items-center gap-2" onClick={() => setSoloFilming(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>;
}

export function HotAirFilmHost({ s, pool, onAnswer }: { s: FD.FeudState; pool: string; onAnswer: (choice: string) => void | Promise<MoveResult> }) {
  const open = useSoloFilming();
  useEffect(() => () => setSoloFilming(false), []);
  const [seen, setSeen] = useState(0);
  const [text, setText] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  // Same suggestions as the game: every survey answer for the topic, so they never give away this board.
  const vocab = useMemo(() => [...new Set(surveysFor(pool).flatMap((x) => [...x.answers, ...x.decoys]))].sort(), [pool]);
  if (!open || !hotairReelable(s, false)) return null;
  const r = s.rounds[s.round];
  const reviewing = s.round > seen && s.round > 0;
  const q = text.trim().toLowerCase();
  const suggestions = r && q.length >= 2 && !hint ? vocab.filter((v) => v.toLowerCase().includes(q) && !r.found[v]).slice(0, 4) : [];
  const submit = async (answer: string) => {
    if (answer.trim().length < 2) return;
    setText("");
    setHint(null);
    const res = await onAnswer(answer.trim());
    if (res?.suggest) { setText(res.suggest); setHint(res.suggest); }
  };
  const box = !s.done && !reviewing && (
    <div className="grid gap-1">
      <input className="min-h-11 w-full rounded-lg bg-white px-3 text-base text-black" placeholder="Type an answer" value={text} autoComplete="off" aria-label="Answer"
        onChange={(e) => { setText(e.target.value); setHint(null); }} onKeyDown={(e) => e.key === "Enter" && void submit(text)} />
      {hint && <p className="m-0 text-sm text-white" role="status">Did you mean {hint}? Press Enter.</p>}
      {suggestions.map((v) => (
        <button key={v} type="button" onClick={() => void submit(v)} className="min-h-10 truncate rounded-lg bg-white/15 px-3 text-left text-sm text-white">{v}</button>
      ))}
    </div>
  );
  return (
    <ReelStage game="hotair" state={{ s, seen }} done={s.done} layout={hotairLayout} controls={box || undefined}
      onClose={() => setSoloFilming(false)} onTap={(id) => { if (id === "continue") setSeen(s.round); }} />
  );
}
