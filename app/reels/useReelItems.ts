"use client";

// Names and canvas-safe pictures for the items a reel draws.
import { useEffect, useState } from "react";
import { cachedImage, fetchCharacterImage } from "../lib/characterImages";
import { canvasImageUrl } from "./images";
import type { ReelItem } from "./filters/blind";

type Source = { name: string; q?: string } | null | undefined;

/** Looks items up by id; pictures fill in as they resolve, and an item without one is drawn by name. */
export function useReelItems(ids: string[], byId: (id: string) => Source): (id: string) => ReelItem | null {
  const [srcs, setSrcs] = useState<Record<string, string | null>>({});
  const key = ids.join("|");
  useEffect(() => {
    let live = true;
    for (const id of ids) {
      const q = byId(id)?.q;
      if (!q) continue;
      const known = cachedImage(q);
      if (known !== undefined) { setSrcs((m) => ({ ...m, [id]: canvasImageUrl(known) })); continue; }
      fetchCharacterImage(q).then((src) => { if (live) setSrcs((m) => ({ ...m, [id]: canvasImageUrl(src) })); });
    }
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (id: string) => {
    const it = byId(id);
    return it ? { name: it.name, src: srcs[id] ?? null } : null;
  };
}
