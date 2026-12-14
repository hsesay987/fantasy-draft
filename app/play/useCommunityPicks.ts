"use client";

// The game's Community picks, fetched once per page load and shared by every setup screen that lists them.
import { useEffect, useState } from "react";
import { customApi } from "../lib/communityApi";
import type { Pick } from "./communityPicks";

let loading: Promise<Pick[]> | null = null;
const load = () =>
  (loading ??= customApi.featured().then((r) => {
    if (!r.ok) { loading = null; return []; } // try again on the next screen; the game works without picks
    return r.data.games.map((g) => ({ slug: g.slug, kind: g.kind, title: g.title, author: g.author, content: g.content }));
  }));

/** Community picks, empty until they arrive (and if they can't be fetched). */
export function useCommunityPicks(): Pick[] {
  const [picks, setPicks] = useState<Pick[]>([]);
  useEffect(() => {
    let live = true;
    load().then((p) => { if (live) setPicks(p); });
    return () => { live = false; };
  }, []);
  return picks;
}

let lineupLoading: Promise<Pick[]> | null = null;
const loadLineup = () =>
  (lineupLoading ??= customApi.lineup().then((r) => {
    if (!r.ok) { lineupLoading = null; return []; }
    return r.data.games.map((g) => ({ slug: g.slug, kind: g.kind, title: g.title, author: g.author }));
  }));

/** Community decks a tournament lineup can plan: pre-approved ones and Community picks. Empty until they arrive. */
export function useLineupDecks(): Pick[] {
  const [decks, setDecks] = useState<Pick[]>([]);
  useEffect(() => {
    let live = true;
    loadLineup().then((d) => { if (live) setDecks(d); });
    return () => { live = false; };
  }, []);
  return decks;
}
