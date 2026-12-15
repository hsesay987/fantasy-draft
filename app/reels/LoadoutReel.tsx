"use client";

// Loadout's reel: the Film it button sits in the game; the filming screen is held by the solo game wrapper
// (LoadoutFilmHost), so it records from the first buy into the final loadout. Only in random-roll mode, where each slot
// offers a few options that fit on the video; the full shop does not.
import { useEffect } from "react";
import { Video } from "lucide-react";
import * as L from "../topicDraft/formats/loadout";
import { vetoOf } from "../topicDraft/veto";
import { loadoutLayout } from "./filters/loadout";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming, useSoloFilming } from "./soloFilm";

/** One person on their own phone (alone or against AI rivals), random-roll mode, no vetoes. */
export const loadoutReelable = (s: L.LoadoutState, online: boolean, ais: string[] = []) =>
  !online && !!s.roll && !vetoOf(s) && s.players.filter((p) => !ais.includes(p)).length === 1;

/** Shown before the first buy: a reel films the whole shop. */
export function FilmLoadoutButton({ s, online, ais = [] }: { s: L.LoadoutState; online: boolean; ais?: string[] }) {
  const able = useCanMakeReels();
  if (!able || !loadoutReelable(s, online, ais) || s.turn > 0) return null;
  return (
    <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-secondary/50 bg-secondary/15 px-4 py-2 text-sm font-semibold text-secondary hover:bg-secondary/25" onClick={() => setSoloFilming(true)}>
      <Video className="h-4 w-4" aria-hidden /> Film it
    </button>
  );
}

/** `onBuy` and `onRoll` act for `me`, the person filming, on the first open slot. */
export function LoadoutFilmHost({ s, ais = [], mystery, onBuy, onRoll }: {
  s: L.LoadoutState; ais?: string[]; mystery?: boolean; onBuy: (slotId: string, itemId: string, me: string) => void; onRoll: (slotId: string, me: string) => void;
}) {
  const open = useSoloFilming();
  useEffect(() => () => setSoloFilming(false), []);
  const me = s.players.find((p) => !ais.includes(p)) ?? "";
  const slot = s.done ? undefined : L.openSlots(s, me)[0];
  const needsRoll = open && !!s.roll && !!slot && L.turnPlayer(s) === me && !s.roll.offers[slot.id];
  useEffect(() => { if (needsRoll) onRoll(slot!.id, me); }, [needsRoll, slot, me, onRoll]);
  if (!open || !loadoutReelable(s, false, ais)) return null;
  return (
    <ReelStage game="loadout" state={{ s, me, mystery }} done={s.done} layout={loadoutLayout}
      onTap={(id) => { if (id.startsWith("opt:") && slot && !s.done && L.turnPlayer(s) === me && L.validate(s, slot.id, id.slice(4)).ok) onBuy(slot.id, id.slice(4), me); }}
      onClose={() => setSoloFilming(false)} />
  );
}
