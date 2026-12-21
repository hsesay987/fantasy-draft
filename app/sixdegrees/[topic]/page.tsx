"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import { DailyCompare } from "../../daily/DailyCompare";
import { track } from "../../lib/analytics";
import { addLink, chainDay, dailyPair, giveUp, linksOf, MAX_LINKS, shortestChain, startChain, undoLink, type ChainGraph, type ChainPerson, type ChainRun } from "../../topicDraft/chain/rules";
import { CHAIN_TOPICS, loadChain } from "../../topicDraft/chain/topics";
import { ChainPicker, ChainSteps, ChainTarget, focusPicker, nameIn, pickNote } from "../ChainBoard";
import { DegreeSky } from "../DegreeSky";
import { chainStreak, countLinks, countMisses, dateOf, saveChain, savedChain, shareChain } from "../saved";

type Game = { g: ChainGraph; day: number; practice: boolean; run: ChainRun; /** A shortest chain for this pair, shown at the end. */ best: string[] };

const gameOf = (g: ChainGraph, day: number, practice: boolean, run: ChainRun): Game => ({ g, day, practice, run, best: shortestChain(g, run.a, run.b)! });
function daily(topic: string, g: ChainGraph): Game {
  const day = chainDay(), [a, b] = dailyPair(g.file, day), saved = savedChain(topic, day);
  return gameOf(g, day, false, saved?.a === a && saved.b === b ? saved : startChain([a, b]));
}

/** Link two people through the people they played with. The topic file loads here and only here. */
export default function SixDegreesGame() {
  const { topic } = useParams<{ topic: string }>();
  const meta = CHAIN_TOPICS.find((t) => t.id === topic);
  const { play } = useSound();
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const verdict = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!meta) return;
    let live = true;
    loadChain(topic).then((g) => { if (live) setGame(daily(topic, g)); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [topic, meta, attempt]);

  if (!meta) return notFound();
  const shell = (body: React.ReactNode) => <PixelShell world="degrees"><div className="ct-page">{body}</div></PixelShell>;
  if (failed) {
    return shell(
      <section className="dc-verdict lost">
        <h2>The game did not load.</h2>
        <p>Check your connection and try again.</p>
        <div className="ct-actions"><PixelButton variant="gold" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>Try again</PixelButton></div>
      </section>,
    );
  }
  if (!game) return shell(<p className="party-status" role="status">Picking today&apos;s pair…</p>);

  const { g, run, day, practice, best } = game;
  const name = (id: string) => nameIn(g, id);
  const last = run.chain.at(-1)!;
  const links = linksOf(run);

  const apply = (next: ChainRun) => {
    setGame({ ...game, run: next });
    setQuitting(false);
    if (!practice) saveChain(topic, day, next);
    if (!next.over) return;
    play(next.won ? "win" : "lose");
    track("sixdegrees_finished", { topic, won: next.won, links: linksOf(next), best: best.length - 1, misses: next.misses, practice });
    requestAnimationFrame(() => { verdict.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); });
  };
  const pick = (p: ChainPerson) => {
    const { run: next, result } = addLink(g, run, p[0]);
    if (result === "miss") play("wrong");
    if (result === "added") play("pick");
    setNote(pickNote(g, meta, last, p, result, MAX_LINKS));
    if (next !== run) apply(next);
    if (!next.over) focusPicker();
  };
  const restart = (next: Game) => { setGame(next); setNote(null); setQuitting(false); setCopied(false); window.scrollTo(0, 0); };
  const practise = () => {
    const pairs = g.file.practice.filter(([a, b]) => a !== run.a || b !== run.b);
    restart(gameOf(g, day, true, startChain(pairs[Math.floor(Math.random() * pairs.length)]!)));
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareChain(run, best.length - 1, `TopPic Six Degrees of ${meta.of} ${practice ? "practice" : `#${day}`}`));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };
  const streak = run.over && !practice ? chainStreak(topic, day) : 0;

  return shell(
    <>
      <Link href="/trivia" className="ct-back">&lt; All trivia</Link>
      <header className="ct-sign dc-sign">
        <div>
          <p className="eyebrow">{practice ? "Practice, not saved" : `Daily #${day}`}</p>
          <h1>Six Degrees of {meta.of}</h1>
        </div>
      </header>

      <DegreeSky from={name(run.a)} to={name(run.b)} links={links} best={best.length - 1} state={run.won ? "won" : run.over ? "lost" : "open"} />

      {run.over ? (
        <section ref={verdict} tabIndex={-1} className={`dc-verdict ${run.won ? "won" : "lost"}`}>
          <h2>{run.won ? (links === best.length - 1 ? "Shortest chain there is!" : `Linked in ${links}`) : "Not this time"}</h2>
          <p role="status">{run.won ? `${countLinks(links)} · best ${best.length - 1} · ${countMisses(run.misses)}` : `It can be done in ${best.length - 1} links.`}{streak > 1 ? ` · ${streak} days in a row` : ""}</p>
          {!practice && <div className="mt-2"><DailyCompare game={`chain:${topic}`} day={dateOf(day)} score={run.won ? (best.length - 1) / links : 0} unit="share of the shortest chain" detail={{ ...(run.won ? { chain: run.chain } : {}), misses: run.misses }} /></div>}
          <div className="ct-actions">
            <PixelButton variant="gold" onClick={copy}>{copied ? "Copied" : "Share result"}</PixelButton>
            <PixelButton variant="alt" onClick={practise}>{practice ? "Another pair" : "Practice pair"}</PixelButton>
            {practice && <PixelButton variant="alt" onClick={() => restart(daily(topic, g))}>Today&apos;s pair</PixelButton>}
          </div>
        </section>
      ) : (
        <p className="px-note m-1">Name a {meta.mate} of the last {meta.person} each time: same team, same season. Reach <b>{name(run.b)}</b> in as few links as you can.</p>
      )}

      <ol className="dc-chain" aria-label={run.over ? "Your chain" : "Chain so far"}>
        <ChainSteps g={g} ids={run.chain} end={run.b} />
        {!run.over && <ChainPicker key={`${run.a}.${run.b}`} g={g} meta={meta} last={last} onPick={pick} />}
        {!run.over && <ChainTarget g={g} id={run.b} />}
      </ol>

      {!run.over && (
        <div className="ct-bar">
          <p className={`ct-status dc-note ${note?.bad ? "bad" : ""}`} role="status">{note?.text ?? `${countMisses(run.misses)} so far. Undo is free.`}</p>
          <div className="flex flex-wrap">
            <PixelButton variant="alt" disabled={links === 0} onClick={() => { apply(undoLink(run)); setNote(null); focusPicker(); }}>Undo</PixelButton>
            <PixelButton variant="alt" onClick={() => (quitting ? apply(giveUp(run)) : setQuitting(true))}>{quitting ? "Tap again to give up" : "Give up"}</PixelButton>
          </div>
        </div>
      )}
      {run.over && !(run.won && links === best.length - 1) && (
        <section>
          <h2 className="dc-best">A shortest chain</h2>
          <ol className="dc-chain"><ChainSteps g={g} ids={best} end={run.b} /></ol>
        </section>
      )}
    </>,
  );
}
