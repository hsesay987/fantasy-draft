"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TopicIcon } from "../components/icons/TopicIcon";
import { PixelShell } from "../components/pixel/PixelUI";
import { PinpointRadar } from "./PinpointRadar";
import { PINPOINT_TOPICS, loadPinpoint, type PinpointRun } from "./topics";
import { MAX_GUESSES, dayNumber } from "./engine";
import "./pinpoint.css";

/** Pick a topic for today's Pinpoint. Topics you already played today show your result. */
export default function PinpointHub() {
  const [day, setDay] = useState<number | null>(null);
  const [runs, setRuns] = useState<Record<string, PinpointRun | null>>({});
  useEffect(() => {
    const d = dayNumber();
    setDay(d);
    setRuns(Object.fromEntries(PINPOINT_TOPICS.map((t) => [t.id, loadPinpoint(t.id, d)])));
  }, []);
  return (
    <PixelShell world="radar">
      <div className="ct-page">
        <Link href="/trivia" className="ct-back">&lt; All trivia</Link>
        <header className="ct-sign pn-sign">
          <div>
            <p className="eyebrow">{day ? `Daily #${day}` : "Daily"}</p>
            <h1>Pinpoint</h1>
          </div>
        </header>
        <div className="pn-hub"><PinpointRadar hints={[]} fresh={null} won={false} /></div>
        <p className="px-note m-1">Something is hiding in the middle of the radar. Guess it in {MAX_GUESSES}: the closer your guess is on real facts, the nearer it lands. Pick a topic.</p>
        <ul className="pn-topics" aria-label="Topics">
          {PINPOINT_TOPICS.map((t) => {
            const r = runs[t.id];
            return (
              <li key={t.id}>
                <Link href={`/pinpoint/${t.id}`}>
                  <TopicIcon id={t.id} />
                  <span className="min-w-0">
                    <b>{t.title}</b>
                    {r?.over ? <em className={r.won ? "" : "lost"}>{r.won ? r.guesses.length : "X"}/{MAX_GUESSES}</em> : r?.guesses.length ? <em className="open">{r.guesses.length} IN</em> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </PixelShell>
  );
}
