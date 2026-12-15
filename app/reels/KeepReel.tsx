"use client";

// Keep or Delete's reel: the Film it button sits in the game; the filming screen is held by the solo game wrapper
// (KeepFilmHost), so it records through the last reveal into the team. Keep and Delete are tapped on the filter.
import { useEffect } from "react";
import { Video } from "lucide-react";
import * as K from "../topicDraft/formats/keep";
import type { Item } from "../topicDraft/types";
import { keepLayout } from "./filters/keep";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming, useSoloFilming } from "./soloFilm";
import { useReelItems } from "./useReelItems";

/** One person on their own phone: alone, or against AI rivals (`ais`) whose turns play out on the filter. */
export const keepReelable = (s: K.KeepState, online: boolean, ais: string[] = []) => !online && s.players.filter((p) => !ais.includes(p)).length === 1;

/** Shown before the first decision: a reel films the whole stream. */
export function FilmKeepButton({ s, online, ais = [] }: { s: K.KeepState; online: boolean; ais?: string[] }) {
  const able = useCanMakeReels();
  if (!able || !keepReelable(s, online, ais) || s.turn > 0) return null;
  return (
    <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-secondary/50 bg-secondary/15 px-4 py-2 text-sm font-semibold text-secondary hover:bg-secondary/25" onClick={() => setSoloFilming(true)}>
      <Video className="h-4 w-4" aria-hidden /> Film it
    </button>
  );
}

/** `onDecide` acts for `me`, the person filming. */
export function KeepFilmHost({ s, ais = [], byId, onDecide }: { s: K.KeepState; ais?: string[]; byId: (id: string) => Item | undefined; onDecide: (keep: boolean, me: string) => void }) {
  const open = useSoloFilming();
  useEffect(() => () => setSoloFilming(false), []);
  const item = useReelItems(s.queue, byId);
  if (!open || !keepReelable(s, false, ais)) return null;
  const me = s.players.find((p) => !ais.includes(p))!;
  return (
    <ReelStage game="keep" state={{ s, me, item }} done={s.done} layout={keepLayout}
      onTap={(id) => { if ((id === "keep" || id === "delete") && !s.done && K.turnPlayer(s) === me) onDecide(id === "keep", me); }} onClose={() => setSoloFilming(false)} />
  );
}
