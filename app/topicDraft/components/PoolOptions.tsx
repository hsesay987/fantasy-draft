"use client";

import { useCallback, useState } from "react";
import { BarChart3, LayoutGrid, Search } from "lucide-react";
import { Chip } from "../../components/ui";

/** How a viewer likes a pool shown: stat bars on or off, and the whole pool or only what they search for. */
export type PoolPrefs = { stats: boolean; mode: "browse" | "search" };

const KEY = "toppic.poolPrefs";
const BASE: PoolPrefs = { stats: true, mode: "browse" };

/** Letters needed before search-only mode shows any matches. */
export const SEARCH_MIN = 2;

function read(): Partial<PoolPrefs> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return {
      ...(typeof raw?.stats === "boolean" ? { stats: raw.stats } : {}),
      ...(raw?.mode === "browse" || raw?.mode === "search" ? { mode: raw.mode } : {}),
    };
  } catch {
    return {};
  }
}

/**
 * The viewer's pool options. A host's default (from the game setup) applies until the viewer picks for themselves;
 * the viewer's own choice is remembered on this device.
 */
export function usePoolPrefs(hostDefault?: Partial<PoolPrefs>): [PoolPrefs, (p: Partial<PoolPrefs>) => void] {
  const [mine, setMine] = useState<Partial<PoolPrefs>>(() => (typeof window === "undefined" ? {} : read()));
  const update = useCallback((p: Partial<PoolPrefs>) => {
    setMine((m) => {
      const n = { ...m, ...p };
      try {
        window.localStorage.setItem(KEY, JSON.stringify(n));
      } catch {
        /* storage blocked: the choice lasts for this page only */
      }
      return n;
    });
  }, []);
  return [{ ...BASE, ...hostDefault, ...mine }, update];
}

/** True when a pool list should show `query`'s matches: always when browsing, after SEARCH_MIN letters in search-only mode. */
export const poolVisible = (prefs: PoolPrefs, query: string) => prefs.mode === "browse" || query.trim().length >= SEARCH_MIN;

/** "Show stats" toggle and, for whole-pool lists, the "Browse whole pool" / "Search only" switch. */
export function PoolOptions({ prefs, onChange, search = true, stats = true }: { prefs: PoolPrefs; onChange: (p: Partial<PoolPrefs>) => void; search?: boolean; stats?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pool options">
      {stats && (
        <Chip className="shrink-0 whitespace-nowrap" selected={prefs.stats} onClick={() => onChange({ stats: !prefs.stats })}>
          <BarChart3 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> Show stats
        </Chip>
      )}
      {search && (
        <>
          <Chip className="shrink-0 whitespace-nowrap" selected={prefs.mode === "browse"} onClick={() => onChange({ mode: "browse" })}>
            <LayoutGrid className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> Browse whole pool
          </Chip>
          <Chip className="shrink-0 whitespace-nowrap" selected={prefs.mode === "search"} onClick={() => onChange({ mode: "search" })}>
            <Search className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> Search only
          </Chip>
        </>
      )}
    </div>
  );
}

/** What a hidden (search-only) pool shows instead of its grid. */
export function SearchPrompt({ query }: { query: string }) {
  const n = query.trim().length;
  return (
    <p className="rounded-xl border border-dashed border-white/15 py-8 text-center text-sm text-muted-foreground">
      {n === 0 ? `Search only: type ${SEARCH_MIN}+ letters to see matches.` : `Keep typing — ${SEARCH_MIN - n} more letter${SEARCH_MIN - n === 1 ? "" : "s"}.`}
    </p>
  );
}

/** The host's default from the game options, if any. */
export const hostPoolDefault = (o: { poolStats?: boolean; poolView?: "browse" | "search" }): Partial<PoolPrefs> => ({
  ...(o.poolStats != null ? { stats: o.poolStats } : {}),
  ...(o.poolView ? { mode: o.poolView } : {}),
});
