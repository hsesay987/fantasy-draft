"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Copy, Crosshair, Shuffle } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../../components/ui";
import { CharacterAvatar } from "../../components/CharacterAvatar";
import { useSound } from "../../components/SoundProvider";
import { MAX_GUESSES, compare, dailyAnswer, dayNumber, formatValue, shareGrid, type Hint } from "../engine";
import { PINPOINT_DATA } from "../data";
import { closestAnswer } from "../../topicDraft/spelling";
import type { Item } from "../../topicDraft/types";
import { PINPOINT_TOPICS, loadPinpoint, pinpointPicks, savePinpoint } from "../topics";
import { track } from "../../lib/analytics";
import { PinpointRadar } from "../PinpointRadar";
import { topicTint } from "../../play/categories";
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
  return <span className="shrink-0 text-xl font-semibold tabular-nums" aria-label={`${value} percent close`}>{n}%</span>;
}

const HEAT = { hit: "bg-emerald-500/25 border-emerald-400/60", warm: "bg-amber-400/20 border-amber-300/50", cold: "bg-white/5 border-white/10", none: "bg-transparent border-dashed border-white/10 text-muted-foreground" } as const;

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

  useEffect(() => {
    if (!practice) setGuesses(loadPinpoint(pool, day)?.guesses ?? []);
  }, [pool, day, practice]);

  const reelItem = useReelItems(answer ? [answer.id] : [], (id) => items.find((i) => i.id === id));
  if (!topic || !answer) return notFound();
  const byId = new Map(items.map((i) => [i.id, i]));
  const hints: Hint[] = guesses.filter((id) => byId.has(id)).map((id) => compare(byId.get(id)!, answer, columns, facts));
  const won = hints.some((h) => h.correct);
  const over = won || hints.length >= MAX_GUESSES;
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
    play(h.correct ? "win" : done ? "lose" : h.closeness >= 70 ? "reveal" : "click");
    if (!practice) savePinpoint(pool, day, { guesses: next, over: done, won: h.correct });
    if (done) track("pinpoint_finished", { pool, won: h.correct, guesses: next.length, practice: !!practice });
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
    <PageShell width="md">
      <PageHeader title={`Pinpoint · ${topic.title}`} subtitle={practice ? "Practice round: a random pick, not saved." : `Daily #${day}. ${MAX_GUESSES} guesses to find today's pick.`} topic={topic.id} tint={topicTint(topic.id)} back={{ href: "/pinpoint", label: "All topics" }} />

      <PinpointRadar hints={hints} fresh={fresh} won={won} />
      <FilmPinpoint view={{ topic: topic.title, columns, hints, over, answer: reelItem(answer.id) ?? { name: answer.name, src: null } }} fresh={guesses.length === 0 && !over}
        text={text} onText={(t) => { setText(t); setHint(null); }} onEnter={enter} matches={matches} onPick={submit} />

      {!over && (
        <div className="relative">
          <label className="sr-only" htmlFor="pp-guess">Guess</label>
          <input id="pp-guess" className={`${controlCls} min-h-12 text-lg`} placeholder={`Type a name (${hints.length + 1} of ${MAX_GUESSES})`} value={text} autoComplete="off"
            onChange={(e) => { setText(e.target.value); setHint(null); }} onKeyDown={(e) => e.key === "Enter" && enter()} aria-describedby={hint && text === hint ? "pp-hint" : undefined} />
          {hint && text === hint && <p id="pp-hint" className="mt-1 text-sm text-muted-foreground" role="status">Did you mean {hint}? Press Enter to submit.</p>}
          {matches.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-xl border border-white/10 bg-background/95 p-1 shadow-xl backdrop-blur" role="listbox">
              {matches.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => submit(i)} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-white/10">
                    <CharacterAvatar name={i.name} query={i.q} size={32} className="rounded-lg" />
                    <span className="min-w-0 truncate">{i.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{i.universe}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {over && (
        <Panel>
          <div className="flex items-center gap-4">
            <CharacterAvatar name={answer.name} query={answer.q} size={72} className="shrink-0 rounded-2xl" />
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{won ? `Got it in ${hints.length}!` : "Out of guesses. It was"}</p>
              <p className="truncate text-2xl font-semibold">{answer.name}</p>
              <p className="text-sm text-muted-foreground">{columns.slice(0, 3).map((c) => formatValue(c, facts[answer.id]?.[c.key])).join(" · ")}</p>
            </div>
          </div>
          {!practice && <DailyCompare game={`pinpoint:${pool}`} day={todayKey()} score={won ? (MAX_GUESSES - hints.length + 1) / MAX_GUESSES : 0} unit="fewer guesses scores higher" />}
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" onClick={copy}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />} {copied ? "Copied" : "Share result"}</Button>
            <Button variant="ghost" onClick={() => { setPractice(items[Math.floor(Math.random() * items.length)]!); setGuesses([]); setFresh(null); }}><Shuffle className="h-4 w-4" aria-hidden /> Practice round</Button>
            <Link href="/pinpoint" className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-5 font-semibold hover:bg-white/10">Another topic</Link>
          </div>
        </Panel>
      )}

      <ol className="space-y-3" aria-label="Your guesses">
        {[...hints].reverse().map((h) => {
          const isNew = h.item.id === fresh;
          return (
          <li key={h.item.id} className={`space-y-3 rounded-2xl border p-3 ${isNew ? "pp-row-new" : ""} ${h.correct ? "border-emerald-400/70 bg-emerald-500/10" : "border-white/10 bg-card/70"}`}>
            <div className="flex items-center gap-3">
              <CharacterAvatar name={h.item.name} query={h.item.q} size={44} className="shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{h.item.name}</p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden><div className={`h-full rounded-full ${isNew ? "pp-fill" : ""} ${h.closeness >= 80 ? "bg-emerald-400" : h.closeness >= 50 ? "bg-amber-300" : "bg-rose-400"}`} style={{ width: `${h.closeness}%` }} /></div>
              </div>
              <Percent value={h.closeness} fresh={isNew} />
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {h.cells.map((c, k) => (
                <div key={c.key} className={`min-w-0 rounded-lg border px-2 py-1.5 ${isNew ? "pp-flip" : ""} ${HEAT[c.heat]}`} style={isNew ? { animationDelay: `${250 + k * 110}ms` } : undefined}>
                  <p className="truncate text-[11px] uppercase tracking-wide text-muted-foreground">{columns[k]!.label}</p>
                  <p className="flex items-start gap-1 text-sm font-semibold leading-snug">
                    <span className="min-w-0 break-words">{c.text}</span>
                    {c.dir === "up" && <ArrowUp className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-label="answer is higher" />}
                    {c.dir === "down" && <ArrowDown className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-label="answer is lower" />}
                  </p>
                </div>
              ))}
            </div>
          </li>
          );
        })}
      </ol>

      {hints.length === 0 && (
        <Panel title="How to play">
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li><Crosshair className="mr-1 inline h-4 w-4" aria-hidden /> Guess any {topic.title.toLowerCase()} pick. The closeness score shows how near you are.</li>
            <li>Each guess shows real facts: {columns.map((c) => c.label.toLowerCase()).join(", ")}.</li>
            <li>Green matches the answer exactly. Yellow is close, or shares some of the answer's list.</li>
            <li>Arrows say if the answer's number is higher or lower.</li>
            <li className="text-xs">Facts from {data?.source}.</li>
          </ul>
        </Panel>
      )}
    </PageShell>
  );
}
