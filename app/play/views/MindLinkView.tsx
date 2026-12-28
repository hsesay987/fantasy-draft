"use client";

// Mind Link in a room: a few words go up and everyone types one word that links them all. Phones type (and vote when
// there are more words than places); the screen shows the words in play, how many have answered, and the chain. Other
// players' answers only arrive with the reveal (the server redacts them), and the vote never shows names or counts.
import { useEffect, useRef, useState } from "react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import type { MLView } from "../../topicDraft/formats/mindlink";
import { ANSWER_MAX, MAX_ROUNDS, isEcho } from "../../topicDraft/mindlink/rules";
import { own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import type { GameSetup } from "../types";
import { isStartVote, mlClock, mlHeadline, mlPhase, mlRanked } from "./mindBoard";
import { Chain, Reveal, Standings, WordChips } from "./mindParts";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, WaitingForHost } from "./partyBits";
import { timeUp } from "./toprungBoard";
import { NOT_SENT, useServerNow, useTypedAnswer } from "./useTypedAnswer";

type Play = ReturnType<typeof useSound>["play"];

/** Unkept picks are sent this long before the vote clock ends, so they land before the server closes the vote. */
const VOTE_SEND_EARLY_MS = 500;
const TITLE = "Mind Link";

export function MindLinkView({ ctl }: { setup: GameSetup; ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as MLView;
  const me = ctl.me ?? "";
  const gone = [...s.gone, ...(ctl.gone ?? [])];
  const seated = s.players.includes(me);
  const out = gone.includes(me);
  const tv = !seated;
  const here = s.players.filter((p) => !gone.includes(p));
  const clock = mlClock(s);
  const writing = s.phase === "start" || s.phase === "answer";
  const last = s.phase === "reveal" ? s.history[s.history.length - 1] : undefined;
  const points = s.mode === "points";

  const seen = useRef({ phase: s.phase, round: s.round });
  useEffect(() => {
    const was = seen.current;
    seen.current = { phase: s.phase, round: s.round };
    if (writing && (was.phase !== s.phase || was.round !== s.round)) play("pick");
    if (s.phase === "reveal" && was.phase !== "reveal") play(last?.linked ? "win" : "reveal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.round]);
  useEffect(() => { window.scrollTo(0, 0); }, [s.phase, s.round]);

  const lastRound = !!last && (last.linked || s.round + 1 >= MAX_ROUNDS || last.next.length < 2 || here.length < 2);

  return (
    <PixelShell world="arcade">
      <div className={`party-page dg-page ml-page ${tv ? "tv" : ""}`}>
        <header className="party-sign dg-sign">
          <div>
            <p className="eyebrow">{TITLE} · {points ? "Points" : "One team"}</p>
            <h1>{mlPhase(s)}</h1>
          </div>
          {clock && <PartyClock deadline={clock.deadline} offset={ctl.offset} total={clock.total} />}
        </header>

        {s.words.length > 0 && s.phase !== "reveal" && (
          <section className="px-box dg-card" aria-label="Words in play">
            <p className="dg-eyebrow">{s.phase === "answer" ? "Type one word that links these" : "Words in play"}</p>
            <WordChips words={s.words} big={tv} label="Words in play" />
          </section>
        )}
        {s.phase === "start" && (
          <section className="px-box dg-card">
            <p className="dg-msg">Everyone types a start word. {s.count} of them go up.</p>
          </section>
        )}

        {writing && (tv || out
          ? <p className="party-status" role="status">{out ? "You left the table. Watching. " : ""}{s.answered} of {here.length} answered</p>
          : <AnswerDesk key={`${s.startedAt}.${s.phase}.${s.round}`} s={s} here={here} me={me} ctl={ctl} play={play} />)}

        {s.phase === "judge" && (
          <section className="px-box dg-card" aria-label="Checking">
            <h2 className="dg-title" role="status">Checking close calls…</h2>
            <p className="dg-msg">Some words are nearly the same. A judge is deciding if they count as one.</p>
          </section>
        )}

        {s.phase === "vote" && (tv || out
          ? <VoteBoard s={s} here={here} />
          : <VoteDesk key={`${s.startedAt}.${s.round}.${isStartVote(s)}`} s={s} here={here} me={me} ctl={ctl} play={play} />)}

        {last && <Reveal r={last} me={seated ? me : null} points={points} big={tv} />}
        {last && (
          <section className="px-box dg-card" aria-label="What happens next">
            {last.linked
              ? <h2 className="dg-title" role="status">{points ? "Everyone linked!" : "Linked!"}</h2>
              : last.next.length > 0 && !lastRound
                ? <><p className="dg-eyebrow">{last.voted ? "The room picked the next words" : "Next words"}</p><WordChips words={last.next} big={tv} label="Next words" /></>
                : <h2 className="dg-title" role="status">{points ? "That was the last round" : "No link this time"}</h2>}
            {points && seated && <p className="dg-msg ml-mine" role="status">{gainLine(own(last.gained, me) ?? 0)}</p>}
          </section>
        )}
        {last && points && <Standings s={s} me={seated ? me : null} />}

        {s.phase === "reveal" && (canMoveOn(ctl)
          ? <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "next", by: me })}>{lastRound ? "Final scores >" : "Next round >"}</PixelButton>
          : <WaitingForHost ctl={ctl} />)}

        {tv && <Chain s={s} />}
        {seated && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

const gainLine = (n: number) => (n > 0 ? `+${n} for you this round.` : "No points for you this round.");

/**
 * A player's start word or answer, saved as they type and locked in with Lock in. The box stays open while the game
 * is paused.
 */
function AnswerDesk({ s, here, me, ctl, play }: { s: MLView; here: string[]; me: string; ctl: GameCtl; play: Play }) {
  const locked = s.locked.includes(me);
  const { form, field, lock, text, error, expired, open } = useTypedAnswer({
    initial: s.mine, me, deadline: mlClock(s)?.deadline ?? s.phaseAt, offset: ctl.offset, paused: !!ctl.paused, locked, dispatch: ctl.dispatch, play,
  });
  const echo = s.phase === "answer" && text.trim() !== "" && isEcho(text, s.used);
  const start = s.phase === "start";
  return (
    <section className="px-box dg-card" aria-label={start ? "Your start word" : "Your link"}>
      <form className="dg-form" {...form}>
        <label className="dg-field">
          <span className="lbl">{start ? "Your start word" : "Your link"}</span>
          <input {...field} maxLength={ANSWER_MAX} placeholder="One word" autoCapitalize="sentences" />
        </label>
        {echo && open && <p className="dg-msg no">Already used in the chain. It won&apos;t count.</p>}
        <p className={`dg-msg ${error ? "no" : ""}`} role="status">
          {error ?? (locked ? "Locked in. Waiting for the others." : expired ? "Time!" : `${s.answered} of ${here.length} answered`)}
        </p>
        {!locked && <PixelButton {...lock} className="dg-lock">Lock in</PixelButton>}
      </form>
    </section>
  );
}

/** The vote for the screen and for a seat that left: the candidates (no names, no counts) and how many have voted. */
function VoteBoard({ s, here }: { s: MLView; here: string[] }) {
  return (
    <section className="px-box dg-card" aria-label="The vote">
      <p className="dg-eyebrow">{isStartVote(s) ? "Picking the start words" : "Picking the next words"}</p>
      <WordChips words={s.candidates} label="Candidates" />
      <p className="dg-msg" role="status">{s.voted} of {here.length} voted</p>
    </section>
  );
}

/** Tap up to `count` candidates, then Keep these. One vote each; it closes at the clock, never while paused. */
function VoteDesk({ s, here, me, ctl, play }: { s: MLView; here: string[]; me: string; ctl: GameCtl; play: Play }) {
  const [picks, setPicks] = useState<string[]>(() => s.myVote);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const voted = s.myVote.length > 0;
  const deadline = mlClock(s)?.deadline ?? s.phaseAt;
  const now = useServerNow(ctl.offset);
  const expired = timeUp(deadline, now, !!ctl.paused);
  const open = !voted && !expired && !sending;
  const shown = voted ? s.myVote : picks;

  const toggle = (w: string) => {
    if (!open) return;
    play("click");
    setPicks((p) => (p.includes(w) ? p.filter((x) => x !== w) : p.length < s.count ? [...p, w] : p));
  };
  const keep = async () => {
    if (!open || !picks.length) return;
    setSending(true);
    try {
      const r = await ctl.dispatch({ type: "vote", by: me, picks });
      setError(r && !r.ok ? NOT_SENT : null);
    } catch { setError(NOT_SENT); } finally { setSending(false); }
  };

  // Picks tapped but not kept go in just before the clock runs out (the vote has no grace on the server), the same way
  // Keep these sends them. Re-armed on an offset correction; never armed while paused.
  const keepRef = useRef(keep);
  useEffect(() => { keepRef.current = keep; });
  useEffect(() => {
    if (ctl.paused) return;
    const t = setTimeout(() => { void keepRef.current(); }, Math.max(0, deadline - VOTE_SEND_EARLY_MS - (Date.now() + ctl.offset)));
    return () => clearTimeout(t);
  }, [deadline, ctl.offset, ctl.paused]);

  return (
    <section className="px-box dg-card" aria-label="Your vote">
      <p className="dg-eyebrow">{isStartVote(s) ? "Pick the start words" : "Pick the next words"}: up to {s.count}</p>
      <ul className="ml-picks" aria-label="Candidates">
        {s.candidates.map((w) => (
          <li key={w}>
            <button type="button" className={`ml-pick ${shown.includes(w) ? "on" : ""}`} aria-pressed={shown.includes(w)} disabled={!open} onClick={() => toggle(w)}>{w}</button>
          </li>
        ))}
      </ul>
      <p className={`dg-msg ${error ? "no" : ""}`} role="status">{error ?? (expired && !voted ? "Time!" : `${s.voted} of ${here.length} voted`)}</p>
      <PixelButton variant="gold" className="dg-lock" disabled={!open || !picks.length} onClick={() => void keep()}>{voted ? "Voted" : "Keep these"}</PixelButton>
    </section>
  );
}

/** Game over. One team: the link (or none) and the chain. Points: the winner and everyone by points. */
export function MindLinkResults({ ctl, onAgain, onRematch }: { setup: GameSetup; ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as MLView;
  const me = ctl.me;
  const headline = mlHeadline(s);
  const team = s.mode === "team";
  const link = s.history.find((h) => h.linked)?.groups.filter((g) => g.members.length > 1).sort((a, b) => b.members.length - a.members.length)[0]?.lead;
  const rows = mlRanked(s);
  const first = rows.filter((r) => r.place === 1);
  const cheer = team ? s.won : first.length === 1;
  return (
    <PixelShell world="arcade">
      <div className="party-page dg-page ml-page">
        <section className={`px-box dg-card dg-winner ${cheer ? "px-confetti" : ""}`}>
          <p className="dg-eyebrow">{TITLE} · {team ? "one team" : "final scores"}</p>
          <h2 role="status">{headline}</h2>
          {team
            ? <p className="dg-msg">{s.won && link ? `Everyone said “${link}”.` : "The room never typed the same word. Try again?"}</p>
            : <p className="dg-msg">{first.length === 1 ? `${first[0]!.points} points` : `${first.map((r) => r.name).join(" and ")} on ${first[0]?.points ?? 0}`}</p>}
        </section>
        {!team && <Standings s={s} me={me} />}
        <Chain s={s} />
        <PartyActions onAgain={onAgain} onRematch={onRematch} />
      </div>
    </PixelShell>
  );
}
