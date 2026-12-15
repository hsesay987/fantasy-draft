"use client";

// One switch for the solo games whose filming screen is held above the game (Summit and Hot Air): the game's Film it
// button turns it on, the host above the game shows the filming screen, and the Daily waits for it before its results.
import { useSyncExternalStore } from "react";

let filming = false;
const listeners = new Set<() => void>();
export const setSoloFilming = (v: boolean) => { filming = v; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Whether a solo filming screen is open, so a page can hold back anything that would unmount it (the Daily's results). */
export const useSoloFilming = () => useSyncExternalStore(subscribe, () => filming, () => false);
