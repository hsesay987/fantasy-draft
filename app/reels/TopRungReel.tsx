"use client";

// Top Rung's reel: Film it before the first answer.
import { useState } from "react";
import { Video } from "lucide-react";
import { toprungLayout, type TRView } from "./filters/toprung";
import { ReelStage, useCanMakeReels } from "./ReelStage";

const buttonClass = "px-btn no-underline inline-flex items-center gap-2";

export function FilmTopRung({ view, done, onPick, onNext }: { view: TRView; done: boolean; onPick: (option: string) => void; onNext: () => void }) {
  const able = useCanMakeReels();
  const [open, setOpen] = useState(false);
  const fresh = view.s.status === "climbing" && view.s.rung === 1 && view.s.picks.length === 0 && !view.beat;
  if (!able || (!open && !fresh)) return null;
  const tap = (id: string) => {
    if (id === "next") return onNext();
    const q = view.s.questions[view.s.rung - 1];
    const o = id.startsWith("opt:") ? q?.options[Number(id.slice(4))] : undefined;
    if (o) onPick(o);
  };
  return (
    <>
      {fresh && <button type="button" className={buttonClass} onClick={() => setOpen(true)}><Video className="h-4 w-4" aria-hidden /> Film it</button>}
      {open && <ReelStage game="toprung" state={view} done={done} layout={toprungLayout} onTap={tap} onClose={() => setOpen(false)} />}
    </>
  );
}
