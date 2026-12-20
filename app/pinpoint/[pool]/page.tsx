"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { TopicIcon } from "../../components/icons/TopicIcon";
import { CharacterAvatar } from "../../components/CharacterAvatar";
import { useSound } from "../../components/SoundProvider";
import { MAX_GUESSES, compare, dailyAnswer, dayNumber, formatValue, shareGrid, type Hint } from "../engine";
import { PINPOINT_DATA } from "../data";
import { closestAnswer } from "../../topicDraft/spelling";
import type { Item } from "../../topicDraft/types";
import { PINPOINT_TOPICS, loadPinpoint, pinpointPicks, savePinpoint } from "../topics";
import { track } from "../../lib/analytics";
import { AirstrikeScene } from "../AirstrikeScene";
import "../pinpoint.css";
import { DailyCompare } from "../../daily/DailyCompare";
import { todayKey } from "../../lib/daily";
import { FilmPinpoint } from "../../reels/PinpointReel";
import { useReelItems } from "../../reels/useReelItems";

/** Counts up to `to` once when `run` is set, so a fresh guess's closeness ticks up with its bar. */
function useCountUp(to: number, run: boolean) {
  const [n, setN] = useState<number | null>(null);
  const raf = useRef(0);
  useEffect(() => {
    if (!run || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [to, run]);
  return run && n !== null ? n : to;
}

function Percent({ value, fresh }: { value: number; fresh: boolean }) {
  const n = useCountUp(value, fresh);
  return <span className="pct" aria-label={`${value} percent close`}>{n}%</span>;
}

const heatClass = (h: Hint) => (h.correct || h.closeness >= 80 ? "hot" : h.closeness >= 50 ? "warm" : "");
/** How a guess sounds when it lands. */
const soundOf = (h: Hint, done: boolean) => (h.correct ? "win" : done ? "lose" : h.closeness >= 70 ? "reveal" : "click");
/** What a cell's color says, for anyone who can't see it. */
const HEAT_SAID = { hit: "match", warm: "close", cold: "no match", none: "not known" } as const;

export default function PinpointGame() {
  const { pool } = useParams<{ pool: string }>();
  const topic = PINPOINT_TOPICS.find((t) => t.id === pool);
  const items = useMemo(() => pinpointPicks(pool), [pool]);
  const data = PINPOINT_DATA[pool];
  const columns = data?.columns ?? [];
  const facts = data?.facts ?? {};
  const day = dayNumber();
  const { play } = useSound();
  const [practice, setPractice] = useState<Item | null>(null);
  const answer = practice ?? (items.length ? dailyAnswer(items, pool, day) : null);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  // Spelling help: a name that matched nothing was close to this one, which is now in the input.
  const [hint, setHint] = useState<string | null>(null);
  // The guess just made, so only it plays its reveal; guesses restored from storage show at rest.
  const [fresh, setFresh] = useState<string | null>(null);
  // The guess whose bomb is still falling. It is already saved, but nothing on the page gives its result away yet.
  const [flying, setFlying] = useState<string | null>(null);
  // The reel covers the page, so there a guess shows its result at once.
  const [filming, setFilming] = useState(false);

  useEffect(() => {
    if (!practice) setGuesses(loadPinpoint(pool, day)?.guesses ?? []);
  }, [pool, day, practice]);

  const reelItem = useReelItems(answer ? [answer.id] : [], (id) => items.find((i) => i.id === id));
  if (!topic || !answer) return notFound();
  const byId = new Map(items.map((i) => [i.id, i]));
  const hints: Hint[] = guesses.filter((id) => byId.has(id)).map((id) => compare(byId.get(id)!, answer, columns, facts));
  const won = hints.some((h) => h.correct);
  const over = won || hints.length >= MAX_GUESSES;
  const landed = flying ? hints.filter((h) => h.item.id !== flying) : hints;
  const settled = over && !flying;
  const q = text.trim().toLowerCase();
  const matches = q.length >= 1 ? items.filter((i) => !guesses.includes(i.id) && i.name.toLowerCase().includes(q)).slice(0, 8) : [];
  /** Enter: the exact name, else the first match, else fill in the closest name and say so. */
  const enter = () => {
    const pick = matches.find((i) => i.name.toLowerCase() === q) ?? matches[0];
    if (pick) return submit(pick);
    const close = closestAnswer(text, items.filter((i) => !guesses.includes(i.id)).map((i) => i.name));
    if (close) { setText(close); setHint(close); }
  };

  const submit = (item: Item) => {
    if (over || guesses.includes(item.id)) return;
    const next = [...guesses, item.id];
    setGuesses(next);
    setFresh(item.id);
    setText("");
    setHint(null);
    const h = compare(item, answer, columns, facts);
    const done = h.correct || next.length >= MAX_GUESSES;
    if (filming || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFlying(null);
      play(soundOf(h, done));
    } else {
      setFlying(item.id);
      play("click");
      // Put a phone's keyboard away so the strike is in view.
      if (window.matchMedia("(pointer: coarse)").matches) (document.activeElement as HTMLElement | null)?.blur();
    }
    if (!practice) savePinpoint(pool, day, { guesses: next, over: done, won: h.correct });
    if (done) track("pinpoint_finished", { pool, won: h.correct, guesses: next.length, practice: !!practice });
  };

  /** The bomb has landed, on time or because the player tapped the scene to skip ahead. */
  const land = () => {
    const h = hints.find((x) => x.item.id === flying);
    if (!h) return;
    setFlying(null);
    play(soundOf(h, over));
  };

  const title = `TopPic Pinpoint #${day} · ${topic.title}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareGrid(hints, practice ? `TopPic Pinpoint practice · ${topic.title}` : title, won));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <PixelShell world="radar">
      <div className="ct-page">
        <Link href="/pinpoint" className="ct-back">&lt; All topics</Link>
        <header className="ct-sign pn-sign">
          <div>
            <p className="eyebrow">{practice ? "Practice, not saved" : `Daily #${day}`}</p>
            <h1>Pinpoint: {topic.title}</h1>
          </div>
          <TopicIcon id={topic.id} />
        </header>

        {settled ? (
          <p className={`pn-done ${won ? "won" : ""}`}>{won ? `Direct hit in ${hints.length}` : "Out of bombs"}</p>
        ) : (
          <div className="pn-guess">
            <label className="sr-only" htmlFor="pp-guess">Guess</label>
            <input id="pp-guess" placeholder={over ? "Last bomb away" : `Type a name (${hints.length + 1} of ${MAX_GUESSES})`} value={text} autoComplete="off" autoCorrect="off" spellCheck={false}
              onChange={(e) => { setText(e.target.value); setHint(null); }} onKeyDown={(e) => e.key === "Enter" && enter()} aria-describedby={hint && text === hint ? "pp-hint" : undefined} />
            {hint && text === hint && <p id="pp-hint" className="px-note m-0 mt-2" role="status">Did you mean {hint}? Press Enter to submit.</p>}
            {matches.length > 0 && (
              <ul aria-label="Matching names">
                {matches.map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => submit(i)}>
                      <CharacterAvatar name={i.name} query={i.q} size={34} />
                      <span className="min-w-0">{i.name}</span>
                      <small>{i.universe}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <AirstrikeScene hints={hints} columns={columns} flying={flying} fresh={fresh} answer={answer} onLand={land} />

        <div className="pn-film"><FilmPinpoint view={{ topic: topic.title, columns, hints, over, answer: reelItem(answer.id) ?? { name: answer.name, src: null } }} fresh={guesses.length === 0 && !over}
          text={text} onText={(t) => { setText(t); setHint(null); }} onEnter={enter} matches={matches} onPick={submit} onFilming={setFilming} /></div>

        {settled && (
          <section className={`pn-found ${won ? "won" : ""}`}>
            <div className="who">
              <CharacterAvatar name={answer.name} query={answer.q} size={72} />
              <div className="min-w-0">
                <p className="px-note" role="status">{won ? `Got it in ${hints.length}!` : "Out of guesses. It was"}</p>
                <h2>{answer.name}</h2>
                <p className="px-note">{columns.slice(0, 3).map((c) => formatValue(c, facts[answer.id]?.[c.key])).join(" · ")}</p>
              </div>
            </div>
            {!practice && <DailyCompare game={`pinpoint:${pool}`} day={todayKey()} score={won ? (MAX_GUESSES - hints.length + 1) / MAX_GUESSES : 0} unit="fewer guesses scores higher" />}
            <div className="ct-actions">
              <PixelButton variant="gold" onClick={copy}>{copied ? "Copied" : "Share result"}</PixelButton>
              <PixelButton variant="alt" onClick={() => { setPractice(items[Math.floor(Math.random() * items.length)]!); setGuesses([]); setFresh(null); setFlying(null); window.scrollTo(0, 0); }}>Practice round</PixelButton>
              <Link href="/pinpoint" className="px-btn alt no-underline">Another topic</Link>
            </div>
          </section>
        )}

        <ol className="pn-list" aria-label="Your guesses, newest first">
          {[...landed].reverse().map((h) => {
            const isNew = h.item.id === fresh;
            return (
              <li key={h.item.id} className={`pn-card ${heatClass(h)} ${isNew ? "new" : ""}`}>
                <div className="pn-top">
                  <CharacterAvatar name={h.item.name} query={h.item.q} size={48} />
                  <div className="min-w-0">
                    <p>{h.item.name}</p>
                    <span className="pn-bar" aria-hidden><i style={{ width: `${h.closeness}%` }} /></span>
                  </div>
                  <Percent value={h.closeness} fresh={isNew} />
                </div>
                <div className="pn-cells">
                  {h.cells.map((c, k) => (
                    <div key={c.key} className={`pn-cell ${c.heat}`} style={isNew ? { animationDelay: `${250 + k * 110}ms` } : undefined}>
                      <p className="k">{columns[k]!.label}</p>
                      <p className="v">
                        <span>{c.text}<span className="sr-only">, {HEAT_SAID[c.heat]}</span></span>
                        {c.dir === "up" && <ArrowUp aria-label="answer is higher" />}
                        {c.dir === "down" && <ArrowDown aria-label="answer is lower" />}
                      </p>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>

        {hints.length === 0 && (
          <section className="px-box px-pad">
            <h2 className="m-0">How to play</h2>
            <ul className="px-note m-0 mt-2 grid list-none gap-2 p-0">
              <li>Guess any {topic.title.toLowerCase()} pick. The nearer its bomb lands to the crate, the closer you are. Tap the scene to skip a strike.</li>
              <li>Each guess shows real facts: {columns.map((c) => c.label.toLowerCase()).join(", ")}.</li>
              <li>Green matches the answer exactly. Yellow is close, or shares some of the answer&apos;s list.</li>
              <li>Arrows say if the answer&apos;s number is higher or lower.</li>
              <li>Facts from {data?.source}.</li>
            </ul>
          </section>
        )}
      </div>
    </PixelShell>
  );
}
