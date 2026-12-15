// The moments of the last solo Blind Rank game on this page, kept so its results screen can make a replay video.
import type { BlindState } from "../topicDraft/formats/blind";
import { addMoment, type Moment } from "./timeline";

let blind: Moment<BlindState>[] = [];

/** Called on every state of a solo game; a new game (nothing placed yet) starts a fresh timeline. */
export function rememberBlind(s: BlindState, at = Date.now()): void {
  blind = s.turn === 0 ? [{ at, state: s }] : addMoment(blind, s, at);
}

export const recentBlind = (): Moment<BlindState>[] => blind;
