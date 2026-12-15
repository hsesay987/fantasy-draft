"use client";

// Positions' reel: the Film it button sits in the game; the filming screen is held by the solo game wrapper
// (PositionFilmHost), so it records from the first pick into the final lineup. Picks and Lock in are tapped on the filter.
import { useEffect } from "react";
import { Video } from "lucide-react";
import * as P from "../topicDraft/formats/position";
import type { Item } from "../topicDraft/types";
import { positionLayout, type PositionReelView } from "./filters/position";
import { ReelStage, useCanMakeReels } from "./ReelStage";
import { setSoloFilming, useSoloFilming } from "./soloFilm";

/** One person on their own phone: alone, or against AI rivals (`ais`), who pick out of view. */
export const positionReelable = (s: P.PositionState, online: boolean, ais: string[] = []) => !online && s.players.filter((p) => !ais.includes(p)).length === 1;

/** Shown before the first pick: a reel films the whole lineup. */
export function FilmPositionButton({ s, online, ais = [] }: { s: P.PositionState; online: boolean; ais?: string[] }) {
  const able = useCanMakeReels();
  const me = s.players.find((p) => !ais.includes(p));
  if (!able || !me || !positionReelable(s, online, ais) || Object.keys(s.assign[me] ?? {}).length > 0) return null;
  return (
    <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-secondary/50 bg-secondary/15 px-4 py-2 text-sm font-semibold text-secondary hover:bg-secondary/25" onClick={() => setSoloFilming(true)}>
      <Video className="h-4 w-4" aria-hidden /> Film it
    </button>
  );
}

/** `onAssign` and `onLock` act for `me`, the person filming; `onRoll` rolls a role's options in random-roll mode. */
export function PositionFilmHost({ s, ais = [], byId, onAssign, onLock, onRoll }: {
  s: P.PositionState; ais?: string[]; byId: (id: string) => Item | undefined;
  onAssign: (roleId: string, itemId: string, me: string) => void; onLock: (me: string) => void; onRoll: (roleId: string, me: string) => void;
}) {
  const open = useSoloFilming();
  useEffect(() => () => setSoloFilming(false), []);
  const me = s.players.find((p) => !ais.includes(p)) ?? "";
  const role = s.roles.find((r) => !s.assign[me]?.[r.id]);
  const needsRoll = open && !!s.roll && !!role && !s.done && !s.locked[me] && !s.roll.offers[me]?.[role.id];
  useEffect(() => { if (needsRoll) onRoll(role!.id, me); }, [needsRoll, role, me, onRoll]);
  if (!open || !positionReelable(s, false, ais)) return null;
  const view: PositionReelView = { s, me, name: (id) => byId(id)?.name ?? "?", fit: (id, r) => { const it = byId(id); return it ? P.roleFit(it, r) : 0; } };
  return (
    <ReelStage game="position" state={view} done={s.done} layout={positionLayout}
      onTap={(id) => {
        if (s.done || s.locked[me]) return;
        if (id === "lock" && P.complete(s, me)) onLock(me);
        else if (id.startsWith("opt:") && role) onAssign(role.id, id.slice(4), me);
      }} onClose={() => setSoloFilming(false)} />
  );
}
