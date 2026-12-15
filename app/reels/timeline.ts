// The moments of a game, kept while it is played, and how a replay video spaces them out.
import { REPLAY_MAX_MS } from "./frame";

export type Moment<S> = { at: number; state: S };

/** Adds a state, unless it is the same object as the last one. */
export function addMoment<S>(t: Moment<S>[], state: S, at: number): Moment<S>[] {
  return t.length && t[t.length - 1]!.state === state ? t : [...t, { at, state }];
}

/** Each moment held `holdMs`; past `capMs`, moments are dropped evenly from the middle, keeping the first and the last. */
export function replaySchedule<S>(t: Moment<S>[], holdMs = 1500, capMs = REPLAY_MAX_MS): { state: S; from: number; to: number }[] {
  const max = Math.max(1, Math.floor(capMs / holdMs));
  let kept = t;
  if (t.length > max) {
    if (max === 1) kept = [t[t.length - 1]!];
    else kept = Array.from({ length: max }, (_, i) => t[Math.round((i * (t.length - 1)) / (max - 1))]!);
  }
  return kept.map((m, i) => ({ state: m.state, from: i * holdMs, to: (i + 1) * holdMs }));
}
