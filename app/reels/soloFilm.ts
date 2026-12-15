"use client";

// One switch for the solo games whose filming screen is held above the game (Summit and Hot Air): the game's Film it
// button turns it on, the host above the game shows the filming screen, and the Daily waits for it before its results.
import { useSyncExternalStore } from "react";

let filming = false;
const listeners = new Set<() => void>();
export const setSoloFilming = (v: boolean) => { filming = v; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

// While filming against the AI, the reel holds the AI back whenever it shows an answer or a finished round, just as the
// page does, until the player taps Continue on the filter.
let holding = false;
const holdListeners = new Set<() => void>();
export const setSoloHolding = (v: boolean) => { if (holding === v) return; holding = v; holdListeners.forEach((l) => l()); };
const subscribeHold = (l: () => void) => { holdListeners.add(l); return () => { holdListeners.delete(l); }; };
const useSoloHolding = () => useSyncExternalStore(subscribeHold, () => holding, () => false);

/** Whether the AI should wait: on the reel's Continue while filming, otherwise on the page's own (`pageHolds`). */
export function useAiPaused(pageHolds: boolean): boolean {
  const filming = useSoloFilming();
  const held = useSoloHolding();
  return filming ? held : pageHolds;
}

/** Whether a solo filming screen is open, so a page can hold back anything that would unmount it (the Daily's results). */
export const useSoloFilming = () => useSyncExternalStore(subscribe, () => filming, () => false);
