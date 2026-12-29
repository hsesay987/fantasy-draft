// Letter Swap's calendar. No word lists here: the Daily tab loads this file.
/** Day 1 of Letter Swap. Set to the day it goes live, before the merge. */
export const SWAP_START = Date.UTC(2026, 11, 29);

/** Today's puzzle number. Days turn at midnight UTC, like the other dailies. */
export const swapDay = (now = Date.now()) => Math.max(1, Math.floor((now - SWAP_START) / 86_400_000) + 1);
/** The UTC date of a puzzle number, as results are filed. */
export const swapDate = (day: number) => new Date(SWAP_START + (day - 1) * 86_400_000).toISOString().slice(0, 10);
