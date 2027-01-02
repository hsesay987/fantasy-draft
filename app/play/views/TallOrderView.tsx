"use client";

// Tall Order in a room: one partner hides words of a ten-word question, the other answers from what is left, and each
// hidden word is a floor won or lost. Everyone plays the same question at once.
import { useEffect, useRef, useState } from "react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import { builderOf, guessersOf, MAX_GUESS, TARGET, WORDS, type TallRound, type TallView as View } from "../../topicDraft/formats/tallorder";
import type { GameCtl } from "../useGame";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, WaitingForHost } from "./partyBits";
import { boldest, headline, pairName, revealRows, toClock } from "./tallBoard";
import { TallTowers } from "./TallTowers";

/** How long before the clock stops a typed answer is sent by itself. */
const LAST_CALL_MS = 1500;

const floors = (n: number) => `${n} floor${n === 1 ? "" : "s"}`;
/** A question with gaps. Every gap is the same width: how long a hidden word is would be a clue. */
function Gapped({ words }: { words: (string | null)[] }) {
  return <p className="to-words">{words.map((w, i) => (w === null ? <i key={i} className="gap"><span className="sr-only">hidden word</span></i> : <span key={i}>{w}</span>))}</p>;
}

export function TallOrderView({ ctl }: { ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as View;
  const me = ctl.me ?? "", gone = ctl.gone ?? [];
  const clock = toClock(s), host = canMoveOn(ctl);
  const last = s.phase === "reveal" ? s.history[s.history.length - 1] : undefined;
  const mine = last?.plays.find((p) => p.team === s.team);
  const live = s.teams.map((_, i) => i).filter((i) => !s.out.includes(i));
  const ready = s.team !== null && s.locked.includes(me);
  const builder = s.team === null ? "" : builderOf(s, s.team);
  const partners = s.team === null ? [] : guessersOf(s, s.team);

  const seen = useRef("");
  useEffect(() => {
    const now = `${s.round}.${s.phase}`;
    if (seen.current && seen.current !== now) play(s.phase === "reveal" ? (mine ? (mine.right ? "win" : mine.voided ? "reveal" : "wrong") : "reveal") : "pick");
    seen.current = now;
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.round, s.phase]);

  return (
    <PixelShell world="site">
      <div className="party-page dg-page to-page">
        <header className="party-sign to-sign">
          <div>
            <p className="eyebrow">Tall Order · Round {s.round + 1}{s.duo ? ` of ${s.total}` : ""}</p>
            <h1>{s.phase === "reveal" ? "The reveal" : s.role === "build" ? (s.phase === "build" ? "Hide words" : "Fingers crossed") : s.role === "guess" ? (s.phase === "build" ? "Get ready" : "Your answer?") : s.phase === "build" ? "Hiding words" : "Guessing"}</h1>
          </div>
          {clock && <PartyClock deadline={clock.deadline} offset={ctl.offset} total={clock.total} />}
        </header>

        {s.role === "build" && s.phase === "build" && s.q && <Builder key={s.round} s={s} me={me} locked={ready} ctl={ctl} partner={pairName(partners)} />}
        {s.role === "build" && s.phase === "guess" && s.shown && (
          <section className="to-card" aria-label="What your partner sees">
            <p className="to-kind">What {pairName(partners)} can see</p>
            <Gapped words={s.shown} />
            <p className="to-answer">Answer: <b>{s.answer}</b> · {floors(s.stake)} at stake</p>
          </section>
        )}
        {s.role === "guess" && s.phase === "build" && <p className="party-status" role="status">{gone.includes(builder) ? `${builder} left, so this round doesn't count for you.` : `${builder} is hiding words. You'll answer from what's left.`}</p>}
        {s.role === "guess" && s.phase === "guess" && (s.shown ? <Guesser key={s.round} s={s} me={me} ctl={ctl} /> : <p className="party-status" role="status">{builder} left, so this round doesn&apos;t count for you.</p>)}

        {s.phase !== "reveal" && (
          <p className="party-status" role="status">{s.locked.length} of {live.length} {live.length === 1 ? "team" : "teams"} ready. {s.role === "watch" ? "" : "No talking until the reveal!"}</p>
        )}
        {last && (
          <section className="to-card to-reveal" aria-label="The answer">
            <h2 role="status">{headline(last, s.teams)}</h2>
            <p className="to-full">{last.q}</p>
            <p className="to-answer">Answer: <b>{last.answer}</b></p>
          </section>
        )}
        {/* The towers moving is the payoff, so they stay near the top of a phone. */}
        <TallTowers s={s} mine={s.team} />
        {last && <Plays s={s} r={last} />}
        {last && (host
          ? <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "next", by: me })}>Next &gt;</PixelButton>
          : <WaitingForHost ctl={ctl} />)}
        {s.players.includes(me) && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

function Builder({ s, me, locked, ctl, partner }: { s: View; me: string; locked: boolean; ctl: GameCtl; partner: string }) {
  // The phone keeps the choice and the server gets each change, so what was tapped stands if the clock runs out.
  const [picked, setPicked] = useState<number[]>(s.hidden);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One at a time and in order, so an older choice can never land after a newer one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(picked); // two taps before a redraw both count
  const hidden = locked ? s.hidden : picked;
  const tap = (i: number) => {
    const next = latest.current.includes(i) ? latest.current.filter((x) => x !== i) : [...latest.current, i];
    latest.current = next;
    setPicked(next);
    setError(null);
    queue.current = queue.current.then(async () => { await ctl.dispatch({ type: "hide", by: me, cells: next }); }).catch(() => {});
  };
  const bad = hidden.length < 1 || hidden.length >= WORDS;
  const lock = async () => {
    setSending(true);
    await queue.current;
    await ctl.dispatch({ type: "hide", by: me, cells: latest.current });
    const r = await ctl.dispatch({ type: "lock", by: me });
    setSending(false);
    if (r && !r.ok) setError(r.error ?? "That didn't send. Try again.");
  };
  return (
    <section className="to-card" aria-label="The question">
      <p className="to-kind">{locked ? "Locked in" : `Tap the words to hide from ${partner}`}</p>
      <div className="to-tiles">
        {s.q!.map((w, i) => <button key={i} type="button" disabled={locked || sending} aria-pressed={hidden.includes(i)} aria-label={`${w}, ${hidden.includes(i) ? "hidden" : "showing"}`} className={hidden.includes(i) ? "off" : ""} onClick={() => tap(i)}>{w}</button>)}
      </div>
      <p className="to-answer">Answer: <b>{s.answer}</b></p>
      <div className="to-row">
        <p className="to-stake" role="status">{hidden.length ? `${floors(hidden.length)} at stake` : "Each hidden word is a floor"}{hidden.length >= WORDS ? ". Leave at least one word" : ""}</p>
        {!locked && <PixelButton variant="gold" disabled={bad || sending} onClick={lock}>Lock it in</PixelButton>}
      </div>
      {error && !locked && <p className="to-error" role="alert">{error}</p>}
    </section>
  );
}

function Guesser({ s, me, ctl }: { s: View; me: string; ctl: GameCtl }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!text.trim()) return;
    const r = await ctl.dispatch({ type: "guess", by: me, text: text.trim() });
    setError(r && !r.ok ? r.error ?? "That didn't send. Try again." : null);
  };
  // What is typed when time runs out counts, as the Builder's taps do: it goes in just before the clock stops.
  const late = useRef(send);
  useEffect(() => { late.current = send; });
  const deadline = toClock(s)?.deadline ?? 0;
  useEffect(() => {
    if (ctl.paused || s.myGuess !== null) return;
    const id = setTimeout(() => void late.current(), Math.max(0, deadline - (Date.now() + ctl.offset) - LAST_CALL_MS));
    return () => clearTimeout(id);
  }, [deadline, ctl.offset, ctl.paused, s.myGuess]);
  return (
    <section className="to-card" aria-label="The question">
      <p className="to-kind">{floors(s.stake)} at stake</p>
      <Gapped words={s.shown!} />
      {s.myGuess !== null ? <p className="to-answer">Your team&apos;s answer: <b>{s.myGuess}</b></p> : (
        <form className="to-row" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <label htmlFor="to-guess" className="sr-only">Your answer</label>
          <input id="to-guess" value={text} maxLength={MAX_GUESS} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Type your answer" onChange={(e) => { setText(e.target.value); setError(null); }} />
          <PixelButton variant="gold" type="submit" disabled={!text.trim()}>Lock it in</PixelButton>
        </form>
      )}
      {error && <p className="to-error" role="alert">{error}</p>}
    </section>
  );
}

/** What each team showed and answered. */
function Plays({ s, r }: { s: View; r: TallRound }) {
  return (
    <section className="to-card to-reveal" aria-label="What each team did">
      <ol>
        {revealRows(r, s.teams).map((p) => (
          <li key={p.team} className={`${p.voided ? "void" : p.right ? "right" : "wrong"} ${p.team === s.team ? "me" : ""}`}>
            <p className="top"><b>{p.name}</b><span>{p.voided ? "didn't count" : p.change > 0 ? `+${p.change}` : p.change < 0 ? `−${-p.change}` : "0"}</span></p>
            {!p.voided && <Gapped words={p.words} />}
            {!p.voided && <p className="said">{p.guess ? `“${p.guess.text}”` : "No answer"}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TallOrderResults({ ctl, onAgain, onRematch }: { ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as View;
  const best = boldest(s.history), names = s.won.map((t) => pairName(s.teams[t] ?? []));
  const title = s.duo ? (s.won.length ? "You built it!" : "Not tall enough") : names.length === 1 ? `${names[0]} win!` : names.length ? "A shared win!" : "Game over";
  return (
    <PixelShell world="site">
      <div className="party-page dg-page to-page">
        <section className={`px-box dg-card dg-winner ${s.won.length === 1 ? "px-confetti" : ""}`}>
          <p className="dg-eyebrow">Tall Order · final towers</p>
          <h2 role="status">{title}</h2>
          <p className="dg-msg">{s.duo ? `${floors(s.teamPoints[0] ?? 0)} in ${s.history.length} round${s.history.length === 1 ? "" : "s"}. The target was ${TARGET}.` : names.length ? `${names.join(" and ")} on ${floors(s.teamPoints[s.won[0]!] ?? 0)}` : "Too few players left to finish."}</p>
        </section>
        <TallTowers s={s} mine={s.team} />
        {best && (
          <section className="px-box dg-card" aria-label="Boldest answer">
            <p className="dg-eyebrow">Boldest answer</p>
            <p className="dg-msg">{pairName(s.teams[best.team] ?? []) || "A team"} got <b>{best.answer}</b> with {best.stake} of {WORDS} words hidden.</p>
            <p className="dg-msg">{best.q}</p>
          </section>
        )}
        <PartyActions onAgain={onAgain} onRematch={onRematch} again="New game" />
      </div>
    </PixelShell>
  );
}
