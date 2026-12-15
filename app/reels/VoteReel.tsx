"use client";

// Vote games' reel: in a room, each player films one card on their own phone (their vote, their guesses, the booths
// opening). The button sits in the game; the filming screen is held by GameBody, so it keeps recording through the reveal.
import { useEffect, useSyncExternalStore } from "react";
import { Video } from "lucide-react";
import type * as V from "../topicDraft/formats/vote";
import { own } from "../topicDraft/party/own";
import { voteLayout, type VoteReelView } from "./filters/vote";
import { ReelStage, useCanMakeReels } from "./ReelStage";

/** A card can take 40 s to vote and 45 s to guess, so a Vote reel may run longer than the usual minute. */
export const VOTE_FILM_MS = 100_000;

// The round being filmed, or null: set by the button in the game, read by the host above it.
let filmed: number | null = null;
const listeners = new Set<() => void>();
const setFilmed = (v: number | null) => { filmed = v; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const buttonClass = "px-btn no-underline inline-flex items-center gap-2";

/** Shown to a seated player while a card is open for voting and they have not voted yet. */
export function FilmVoteButton({ s, me }: { s: V.VoteState; me: string }) {
  const able = useCanMakeReels();
  if (!able || !s.players.includes(me) || s.phase !== "vote" || own(s.votes, me) || s.done) return null;
  return <button type="button" className={buttonClass} onClick={() => setFilmed(s.round)}><Video className="h-4 w-4" aria-hidden /> Film this card</button>;
}

/** The filmed card as the reel shows it: live while it is open, and its reveal once the room has moved past it. */
export function heldOn(s: V.VoteState, round: number): V.VoteState {
  if (s.round <= round || !s.history[round]) return s;
  return { ...s, round, phase: "reveal", votes: {}, guesses: {}, history: s.history.slice(0, round + 1) };
}

/** Once Film this card is tapped, the filming screen. It stops a moment after that card's booths open. */
export function VoteFilmHost({ s, me, title, gone, onVote, onGuess }: { s: V.VoteState; me: string; title: string; gone: string[]; onVote: (side: V.Side) => void; onGuess: (target: string, side: V.Side) => void }) {
  const round = useSyncExternalStore(subscribe, () => filmed, () => null);
  useEffect(() => () => setFilmed(null), []);
  if (round === null || !s.players.includes(me)) return null;
  const shown = heldOn(s, round);
  const done = shown.phase === "reveal" || s.done;
  const view: VoteReelView = { s: shown, me, title, gone };
  return (
    <ReelStage game="vote" state={view} done={done} layout={voteLayout} maxMs={VOTE_FILM_MS} onClose={() => setFilmed(null)}
      onTap={(id) => {
        if (s.round !== round) return;
        if (id.startsWith("side:")) return onVote(id.slice(5) as V.Side);
        const [, i, side] = id.split(":");
        const target = (own(s.targets, me) ?? [])[Number(i)];
        if (target && (side === "a" || side === "b")) onGuess(target, side);
      }} />
  );
}
