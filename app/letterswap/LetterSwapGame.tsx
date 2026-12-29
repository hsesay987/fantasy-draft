"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PixelButton, PixelShell } from "../components/pixel/PixelUI";
import { useSound } from "../components/SoundProvider";
import { DailyCompare } from "../daily/DailyCompare";
import { track } from "../lib/analytics";
import { swapDate, swapDay } from "../topicDraft/swap/day";
import { backTo, bestLadder, dailySwap, giveUp, isWord, practiceSwap, startSwap, stepsOf, takeBack, tryWord, type SwapRun } from "../topicDraft/swap/rules";
import { replaceAt, stepNote } from "./board";
import { countSteps, savedSwap, saveSwap, shareSwap, swapStreak } from "./saved";
import { LadderList, SwapBoard, SwapKeys } from "./SwapBoard";

type Game = { day: number; practice: boolean; run: SwapRun; best: string[] };
const gameOf = (day: number, practice: boolean, run: SwapRun): Game => ({ day, practice, run, best: bestLadder(run.start, run.target)! });
function daily(): Game {
  const day = swapDay(), pair = dailySwap(day), saved = savedSwap(day);
  return gameOf(day, false, saved && saved.start === pair[0] && saved.target === pair[1] && saved.ladder.every(isWord) ? saved : startSwap(pair));
}
const HOW = "Pick a tile, then a letter. Every step must be a real word.";
const GOING = "Tap an earlier word to go back to it.";

/** Turn the start word into the target, one letter at a time. */
export function LetterSwapGame() {
  const { play } = useSound();
  const [game, setGame] = useState<Game | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [miss, setMiss] = useState<string | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const verdict = useRef<HTMLElement>(null);
  const shaking = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});

  // Read after mount: today's ladder lives in this browser's storage, which the server cannot see.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setGame(daily()); return () => clearTimeout(shaking.current); }, []);

  const calm = () => { clearTimeout(shaking.current); setMiss(null); setNote(null); setQuitting(false); };
  const apply = (g: Game, run: SwapRun) => {
    setGame({ ...g, run });
    if (!g.practice) saveSwap(g.day, run);
    if (!run.over) return;
    play(run.won ? "win" : "lose");
    track("letterswap_finished", { won: run.won, steps: stepsOf(run), best: g.best.length - 1, practice: g.practice });
    requestAnimationFrame(() => { verdict.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); });
  };
  const letter = (c: string) => {
    if (!game || game.run.over) return;
    if (at === null) return setNote("Pick a tile first");
    const word = replaceAt(game.run.ladder.at(-1)!, at, c), { run, result } = tryWord(game.run, word);
    calm();
    if (run !== game.run) { if (!run.over) play("pick"); return apply(game, run); }
    const why = stepNote(result);
    if (!why) return;
    play("wrong");
    setNote(`${word.toUpperCase()}: ${why}`);
    setMiss(word);
    shaking.current = setTimeout(() => setMiss(null), 600);
  };
  const move = (run: SwapRun) => { if (game && run !== game.run) { calm(); apply(game, run); } };

  // The physical keyboard plays too. The handler is kept fresh in a ref so the listener is added once.
  useEffect(() => {
    onKey.current = (e) => {
      if (!game || game.run.over || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      if (/^[a-z]$/i.test(e.key)) letter(e.key.toLowerCase());
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setAt((i) => (e.key === "ArrowRight" ? (i === null ? 0 : (i + 1) % 4) : i === null ? 3 : (i + 3) % 4)); }
      else if (e.key === "Backspace") { e.preventDefault(); move(takeBack(game.run)); }
    };
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  if (!game) return <PixelShell world="station"><div className="ct-page"><p className="party-status" role="status">Setting the board…</p></div></PixelShell>;

  const { run, day, practice, best } = game;
  const steps = stepsOf(run), least = best.length - 1, perfect = run.won && steps === least;
  const restart = (g: Game) => { calm(); setAt(null); setCopied(false); setGame(g); window.scrollTo(0, 0); };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareSwap(run, least, `TopPic Letter Swap ${practice ? "practice" : `#${day}`}`));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };
  const practise = () => restart(gameOf(day, true, startSwap(practiceSwap(Math.random, [run.start, run.target]))));
  const streak = run.over && !practice ? swapStreak(day) : 0;

  return (
    <PixelShell world="station">
      <div className="ct-page">
        <Link href="/trivia" className="ct-back">&lt; All trivia</Link>
        <header className="ct-sign ls-sign">
          <div>
            <p className="eyebrow">{practice ? "Practice, not saved" : `Daily #${day}`}</p>
            <h1>Letter Swap</h1>
          </div>
          <p className="ls-count">Best {least} · Steps {steps}</p>
        </header>

        {run.over ? (
          <>
            <section ref={verdict} tabIndex={-1} className={`dc-verdict ${run.won ? "won" : "lost"}`}>
              <h2>{perfect ? "Best there is!" : run.won ? `Solved in ${steps}` : "Not this time"}</h2>
              <p role="status">{run.won ? `${countSteps(steps)} · best ${least}` : `It can be done in ${countSteps(least)}.`}{streak > 1 ? ` · ${streak} days in a row` : ""}</p>
              {!practice && <div className="mt-2"><DailyCompare game="swap" day={swapDate(day)} score={run.won ? least / steps : 0} unit="share of the best ladder" detail={run.won ? { ladder: run.ladder } : {}} /></div>}
              <div className="ct-actions">
                <PixelButton variant="gold" onClick={copy}>{copied ? "Copied" : "Share result"}</PixelButton>
                <PixelButton variant="alt" onClick={practise}>{practice ? "Another pair" : "Practice"}</PixelButton>
                {practice && <PixelButton variant="alt" onClick={() => restart(daily())}>Today&apos;s pair</PixelButton>}
              </div>
            </section>
            <div className="ls-ends">
              <section><h2 className="dc-best">Your ladder</h2><LadderList words={run.ladder} target={run.target} /></section>
              {!perfect && <section><h2 className="dc-best">A best ladder</h2><LadderList words={best} target={run.target} /></section>}
            </div>
          </>
        ) : (
          <>
            <SwapBoard run={run} at={at} miss={miss} onTile={(i) => { setAt(i); setNote(null); }} onBack={(i) => move(backTo(run, i))} />
            <p className={`ct-status ${note ? "" : "calm"} ls-note`} role="status">{note ?? (steps ? GOING : HOW)}</p>
            <SwapKeys onLetter={letter} idle={at === null} />
            <div className="ct-actions">
              <PixelButton variant="alt" disabled={steps === 0} onClick={() => move(takeBack(run))}>Take back</PixelButton>
              <PixelButton variant="alt" onClick={() => (quitting ? move(giveUp(run)) : setQuitting(true))}>{quitting ? "Tap again to give up" : "Give up"}</PixelButton>
              {practice && <PixelButton variant="alt" onClick={() => restart(daily())}>Today&apos;s pair</PixelButton>}
            </div>
          </>
        )}
      </div>
    </PixelShell>
  );
}
