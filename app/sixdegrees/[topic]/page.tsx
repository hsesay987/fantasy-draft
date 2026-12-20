"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { CharacterAvatar } from "../../components/CharacterAvatar";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import { DailyCompare } from "../../daily/DailyCompare";
import { track } from "../../lib/analytics";
import { addLink, chainDay, dailyPair, giveUp, linkReason, linksOf, MAX_LINKS, personOf, searchPeople, seasonName, shortestChain, startChain, undoLink, type ChainGraph, type ChainPerson, type ChainRun } from "../../topicDraft/chain/rules";
import { CHAIN_TOPICS, loadChain } from "../../topicDraft/chain/topics";
import { DEGREES, DegreeSky } from "../DegreeSky";
import { chainStreak, countLinks, countMisses, dateOf, saveChain, savedChain, shareChain } from "../saved";

type Game = { g: ChainGraph; day: number; practice: boolean; run: ChainRun; /** A shortest chain for this pair, shown at the end. */ best: string[] };

const gameOf = (g: ChainGraph, day: number, practice: boolean, run: ChainRun): Game => ({ g, day, practice, run, best: shortestChain(g, run.a, run.b)! });
function daily(topic: string, g: ChainGraph): Game {
  const day = chainDay(), [a, b] = dailyPair(g.file, day), saved = savedChain(topic, day);
  return gameOf(g, day, false, saved?.a === a && saved.b === b ? saved : startChain([a, b]));
}
const years = (p: ChainPerson) => `${seasonName(p[2]).slice(0, 4)} to ${p[3]}`;

/** Link two people through the people they played with. The topic file loads here and only here. */
export default function SixDegreesGame() {
  const { topic } = useParams<{ topic: string }>();
  const meta = CHAIN_TOPICS.find((t) => t.id === topic);
  const { play } = useSound();
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const verdict = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!meta) return;
    let live = true;
    loadChain(topic).then((g) => { if (live) setGame(daily(topic, g)); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [topic, meta, attempt]);

  const hits = useMemo(() => (game ? searchPeople(game.g, typed) : []), [game, typed]);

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
  const name = (id: string) => personOf(g, id)?.[1] ?? id;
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
    if (result === "repeat") setNote({ text: `${p[1]} is already in the chain.`, bad: true });
    else if (result === "full") setNote({ text: `${MAX_LINKS} links is the limit. Undo a few and try another way.`, bad: true });
    else if (result === "miss") { play("wrong"); setNote({ text: `${p[1]} and ${name(last)}: ${meta.miss.toLowerCase()}. That's a miss.`, bad: true }); }
    else { if (result === "added") play("pick"); setNote({ text: `${p[1]} links: ${linkReason(g, last, p[0])}.`, bad: false }); }
    setTyped("");
    setActive(0);
    if (next !== run) apply(next);
    if (!next.over) input.current?.focus();
  };
  const restart = (next: Game) => { setGame(next); setNote(null); setTyped(""); setQuitting(false); setCopied(false); window.scrollTo(0, 0); };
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

  const steps = (ids: string[]) => ids.map((id, i) => (
    <li key={id} className={i === 0 || id === run.b ? "end" : ""}>
      {i > 0 && <span className="why">{linkReason(g, ids[i - 1]!, id)}</span>}
      <span className="who">{i === 0 || id === run.b ? <CharacterAvatar name={name(id)} query={`wiki:${name(id)}`} size={44} /> : <i className={`deg ${i > DEGREES ? "far" : ""}`} aria-hidden>{i}°</i>}<b>{name(id)}</b></span>
    </li>
  ));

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
        {steps(run.chain)}
        {!run.over && (
          <li className="next">
            <label htmlFor="dc-name">Who played with {name(last)}?</label>
            <input id="dc-name" ref={input} value={typed} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={`Type a ${meta.person}'s name`}
              role="combobox" aria-expanded={hits.length > 0} aria-controls="dc-hits" aria-autocomplete="list" aria-activedescendant={hits.length ? `dc-hit-${active}` : undefined}
              onChange={(e) => { setTyped(e.target.value); setActive(0); }}
              onKeyDown={(e) => {
                if (e.key === "Escape") return setTyped("");
                if (!hits.length) return;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); }
                if (e.key === "Enter") { e.preventDefault(); pick(hits[active]!); }
              }} />
            {hits.length > 0 && (
              <ul id="dc-hits" role="listbox" aria-label="Matching names">
                {hits.map((p, i) => (
                  <li key={p[0]} id={`dc-hit-${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
                    <b>{p[1]}</b><span>{years(p)}</span>
                  </li>
                ))}
              </ul>
            )}
            {typed.trim().length > 1 && !hits.length && <p className="none">No {meta.person} by that name. Check the spelling.</p>}
          </li>
        )}
        {!run.over && <li className="end target"><span className="who"><CharacterAvatar name={name(run.b)} query={`wiki:${name(run.b)}`} size={44} /><b>{name(run.b)}</b></span></li>}
      </ol>

      {!run.over && (
        <div className="ct-bar">
          <p className={`ct-status dc-note ${note?.bad ? "bad" : ""}`} role="status">{note?.text ?? `${countMisses(run.misses)} so far. Undo is free.`}</p>
          <div className="flex flex-wrap">
            <PixelButton variant="alt" disabled={links === 0} onClick={() => { apply(undoLink(run)); setNote(null); input.current?.focus(); }}>Undo</PixelButton>
            <PixelButton variant="alt" onClick={() => (quitting ? apply(giveUp(run)) : setQuitting(true))}>{quitting ? "Tap again to give up" : "Give up"}</PixelButton>
          </div>
        </div>
      )}
      {run.over && !(run.won && links === best.length - 1) && (
        <section>
          <h2 className="dc-best">A shortest chain</h2>
          <ol className="dc-chain">{steps(best)}</ol>
        </section>
      )}
    </>,
  );
}
