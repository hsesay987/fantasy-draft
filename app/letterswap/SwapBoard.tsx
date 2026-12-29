"use client";

// The departure board: the target on top, the ladder so far, and the word being changed; and the keys under it.
import { useEffect, useRef } from "react";
import type { SwapRun } from "../topicDraft/swap/run";

/** A word on small flaps. Letters already where the target needs them are lit. */
export function FlapWord({ word, target }: { word: string; target?: string }) {
  return (
    <span className="ls-word" aria-hidden>
      {[...word].map((c, i) => <i key={i} className={target?.[i] === c ? "ok" : ""}>{c}</i>)}
    </span>
  );
}

/** `miss` is a refused word, shown for a moment while the tiles shake. */
export function SwapBoard({ run, at, miss, onTile, onBack }: { run: SwapRun; at: number | null; miss: string | null; onTile: (i: number) => void; onBack: (i: number) => void }) {
  const past = useRef<HTMLOListElement>(null);
  const steps = run.ladder.length - 1, now = run.ladder[steps]!;
  useEffect(() => { past.current?.scrollTo({ top: past.current.scrollHeight }); }, [steps]);
  return (
    <section className="ls-board" aria-label="Your ladder">
      <p className="ls-target"><span className="lab">To</span><FlapWord word={run.target} /><span className="sr-only">{run.target}</span></p>
      {steps > 0 && (
        <ol ref={past} className="ls-past" tabIndex={-1}>
          {run.ladder.slice(0, -1).map((w, i) => (
            <li key={w}>
              <button type="button" onClick={() => onBack(i)} aria-label={`Go back to ${w}`}>
                <span className="lab">{i || "From"}</span><FlapWord word={w} target={run.target} /><span className="back" aria-hidden>↩</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className={`ls-now ${miss ? "miss" : ""}`} role="group" aria-label={`Now: ${now}. Pick a letter to change.`}>
        {[...(miss ?? now)].map((c, i) => (
          <button key={i} type="button" aria-pressed={at === i} aria-label={`Letter ${i + 1}, ${c}`} className={`${at === i ? "on" : ""} ${run.target[i] === c ? "ok" : ""}`} onClick={() => onTile(i)}><span key={c} className={!miss && steps > 0 && run.ladder[steps - 1]![i] !== c ? "flip" : ""}>{c}</span></button>
        ))}
      </div>
    </section>
  );
}

/** The page's own keys, so a phone's keyboard never covers the board. */
export function SwapKeys({ onLetter, idle }: { onLetter: (c: string) => void; idle: boolean }) {
  return (
    <div className={`ls-keys ${idle ? "idle" : ""}`} role="group" aria-label="Letters">
      {["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((row) => (
        <div key={row}>{[...row].map((c) => <button key={c} type="button" aria-label={c} aria-disabled={idle} onClick={() => onLetter(c)}>{c}</button>)}</div>
      ))}
    </div>
  );
}

/** A finished ladder, start to end. */
export function LadderList({ words, target }: { words: string[]; target: string }) {
  return <ol className="ls-list">{words.map((w, i) => <li key={w}><span className="lab">{i || "From"}</span><FlapWord word={w} target={target} /><span className="sr-only">{w}</span></li>)}</ol>;
}
