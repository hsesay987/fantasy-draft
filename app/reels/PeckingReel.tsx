"use client";

// Pecking Order's reel (solo and the Daily): Film it before the first pick. The button sits in the game; the filming
// screen (FilmPecking) is rendered in both the playing and the finished screen so it records into the final score. The
// filter shows the question, the clock and the pick over the camera; the slider, the name box and Next sit under the
// video, which the recording leaves out.
import { useEffect, useState } from "react";
import { Video } from "lucide-react";
import type { PeckView } from "../topicDraft/formats/pecking";
import { normName } from "../topicDraft/pecking/normName";
import { peckingLayout } from "./filters/pecking";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming, useSoloFilming } from "./soloFilm";

type Props = {
  v: PeckView;
  me: string;
  rank: number;
  onRank: (n: number) => void;
  onLockRank: () => void;
  text: string;
  onText: (t: string) => void;
  onPickName: (name: string) => void;
  /** "Did you mean …?" after a near miss. */
  hint: string | null;
  onNext: () => void;
};

const btn = "min-h-11 rounded-lg px-4 text-sm font-semibold";

const freshOf = (v: PeckView, me: string) => !v.done && v.round === 0 && v.phase === "question" && !v.answers[me];

/** Shown before the first pick: a reel films every question. */
export function FilmPeckingButton({ v, me }: { v: PeckView; me: string }) {
  const able = useCanMakeReels();
  if (!able || !freshOf(v, me)) return null;
  return <button type="button" className="px-btn no-underline inline-flex items-center gap-2" onClick={() => setSoloFilming(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>;
}

export function FilmPecking({ v, me, rank, onRank, onLockRank, text, onText, onPickName, hint, onNext }: Props) {
  const open = useSoloFilming();
  useEffect(() => () => setSoloFilming(false), []);
  // The clock on the filter counts down between game ticks.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [open]);
  if (!open) return null;
  const q = v.done ? null : v.questions[v.round];
  const asking = !!q && v.phase === "question" && !v.answers[me];
  const key = normName(text);
  const hits = asking && q?.kind === "name" && key ? (q.choices ?? []).filter((c) => normName(c).includes(key)).slice(0, 4) : [];
  const send = (name: string) => { if (name.trim()) onPickName(name.trim()); };
  const controls = (
    <div className="grid gap-2">
      {asking && q?.kind === "rank" && (
        <div className="flex items-center gap-3">
          <input type="range" min={1} max={q.size} value={rank} onChange={(e) => onRank(Number(e.target.value))} aria-label="Rank" className="w-full" />
          <button type="button" onClick={onLockRank} className={`${btn} shrink-0 bg-white text-black`}>Lock #{rank}</button>
        </div>
      )}
      {asking && q?.kind === "name" && (
        <>
          <div className="flex gap-2">
            <input className="min-h-11 w-full min-w-0 rounded-lg bg-white px-3 text-base text-black" placeholder="Type a name" value={text} autoComplete="off" aria-label="Type a name"
              onChange={(e) => onText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(text)} />
            <button type="button" disabled={!text.trim()} onClick={() => send(text)} className={`${btn} bg-white text-black disabled:opacity-50`}>Lock</button>
          </div>
          {hint && <p className="m-0 text-sm text-white" role="status">Did you mean {hint}? Press Enter.</p>}
          {hits.map((c) => <button key={c} type="button" onClick={() => send(c)} className="min-h-10 truncate rounded-lg bg-white/15 px-3 text-left text-sm text-white">{c}</button>)}
        </>
      )}
      {!v.done && v.phase === "reveal" && <button type="button" onClick={onNext} className={`${btn} bg-white text-black`}>{v.round + 1 >= v.total ? "Final score" : "Next question"}</button>}
    </div>
  );
  return <ReelStage game="pecking" state={{ v, me, rank, text, now }} done={v.done} layout={peckingLayout} onTap={() => {}} controls={controls} onClose={() => setSoloFilming(false)} />;
}
