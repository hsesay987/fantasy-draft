"use client";

// Top Rung in a room. Each phone climbs: the rung's question, four options, the lifelines and a walk-away button, on a
// 20 s clock. A player who is out watches the ladder. The big screen (and anyone without a seat) shows the ladder with
// every player's chip on their rung, and the answer with who climbed or fell once the rung closes.
import { useEffect, useRef, useState } from "react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { Sprite } from "../../components/pixel/Sprite";
import { useSound } from "../../components/SoundProvider";
import { ANSWER_MS, REVEAL_MS, type Climber, type TRView } from "../../topicDraft/formats/toprung";
import { LEDGES, ledgePoints, pointsAt, type Lifeline } from "../../topicDraft/toprung/ladder";
import { own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import type { GameSetup } from "../types";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, playerSprite, WaitingForHost } from "./partyBits";
import { mineThisRung, rungOutcome, timeUp, trHeadline, trRanked } from "./toprungBoard";
import { TrLadder, TrLifelines, TrOutcome, TrQuestion } from "./toprungParts";

const pts = (n: number) => n.toLocaleString("en-US");

export function TopRungRoomView({ ctl }: { setup: GameSetup; ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as TRView;
  const me = ctl.me ?? "";
  const gone = ctl.gone ?? [];
  const seated = s.players.includes(me);
  const mine = seated ? own(s.climbers, me) : undefined;
  const asking = s.phase === "ask";
  const phaseMs = asking ? ANSWER_MS : REVEAL_MS;
  const deadline = s.phaseAt + phaseMs;
  const outcome = rungOutcome(s);
  const climbingNow = s.players.filter((p) => own(s.climbers, p)?.status === "climbing").length;

  // Sounds: a new rung, then the reveal as this player lived it.
  const seen = useRef({ phase: s.phase, rung: s.rung });
  useEffect(() => {
    const was = seen.current;
    seen.current = { phase: s.phase, rung: s.rung };
    if (asking && (was.phase !== "ask" || was.rung !== s.rung)) play("pick");
    if (!asking && was.phase !== "reveal") {
      if (outcome && seated && (outcome.fell.includes(me) || outcome.missed.includes(me))) play("fall");
      else if (outcome && seated && outcome.climbed.includes(me)) play(mine?.status === "top" ? "lamp" : LEDGES.includes(outcome.rung) ? "ledge" : "rung");
      else play("reveal");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.rung]);
  useEffect(() => { window.scrollTo(0, 0); }, [s.phase, s.rung]);

  const tv = !seated;
  const climbing = !!mine && mine.status === "climbing";

  return (
    <PixelShell world="ladder">
      <div className={`party-page trr-page ${tv ? "tv" : ""}`}>
        <header className="tr-sign">
          <div>
            <p className="eyebrow">Top Rung · {s.topic}</p>
            <h1>{asking ? `Rung ${s.rung} of ${s.total}` : `Rung ${s.rung} · Reveal`}</h1>
          </div>
          {seated && <p className="tr-score m-0"><b>{pts(own(s.points, me) ?? 0)}</b><span>points{mine?.status === "climbing" && mine.lives !== undefined && <> · {livesLine(mine.lives)}</>}</span></p>}
          <PartyClock deadline={deadline} offset={ctl.offset} total={phaseMs} />
        </header>

        {asking && (seated && climbing && mine && s.question
          ? <ClimbDesk key={`${s.startedAt}.${s.rung}`} s={s} c={mine} me={me} ctl={ctl} play={play} />
          : (
            <>
              {seated && mine && <OutCard c={mine} points={own(s.points, me) ?? 0} />}
              {s.question && <TrQuestion q={s.question} pick={null} disabled big={tv} />}
              <p className="party-status" role="status">{s.answeredCount} of {climbingNow} locked in</p>
            </>
          ))}

        {!asking && s.question && (
          <>
            <TrQuestion q={s.question} pick={mine?.pick ?? null} hidden={mine?.hidden} poll={mine?.poll} disabled big={tv} />
            {seated && mine && (mineThisRung(outcome, me)
              ? <MyReveal c={mine} fell={!!outcome?.fell.includes(me)} missed={!!outcome?.missed.includes(me)} points={own(s.points, me) ?? 0} />
              : mine.status !== "climbing" && <OutCard c={mine} points={own(s.points, me) ?? 0} />)}
            {outcome && <TrOutcome o={outcome} />}
            {mine?.swapped && <p className="party-status">You swapped, so this was your own question.</p>}
          </>
        )}

        {!asking && (canMoveOn(ctl)
          ? <PixelButton variant="gold" onClick={() => ctl.dispatch({ type: "next", by: me })}>{climbingNow > 0 && s.rung < s.total ? "Next rung >" : "Final scores >"}</PixelButton>
          : <WaitingForHost ctl={ctl} />)}

        <section className="px-box pk-card" aria-label="Where everyone stands">
          <h3 className="pk-sub">The ladder</h3>
          <TrLadder s={s} me={me} gone={gone} />
        </section>

        {seated && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

/** If the server hasn't confirmed a pick by now it was lost, so the options come back. */
const TAP_RETRY_MS = 3000;

/** One climber's controls for this rung. Keyed by rung, so a new rung starts fresh. */
function ClimbDesk({ s, c, me, ctl, play }: { s: TRView; c: Climber; me: string; ctl: GameCtl; play: ReturnType<typeof useSound>["play"] }) {
  const q = s.question!;
  const deadline = s.phaseAt + ANSWER_MS;
  // Shown straight away, because party moves wait for the server.
  const [tap, setTap] = useState<string | null>(null);
  const [walking, setWalking] = useState(false);
  const [busy, setBusy] = useState(false);
  const pick = c.pick ?? tap;

  useEffect(() => {
    if (tap === null || c.pick !== null) return;
    const id = setTimeout(() => setTap(null), TAP_RETRY_MS);
    return () => clearTimeout(id);
  }, [tap, c.pick]);

  // The controls close when the clock runs out, a moment before the server closes the rung. The clock ticks from the
  // latest offset, so a pause (the server clock stands still) or an offset correction never closes them early.
  const [now, setNow] = useState(() => Date.now() + ctl.offset);
  useEffect(() => {
    const tick = () => setNow(Date.now() + ctl.offset);
    const first = setTimeout(tick, 0); // read the new offset at once, not 250 ms later
    const id = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ctl.offset]);
  const outOfTime = timeUp(deadline, now, !!ctl.paused);

  const open = pick === null && !outOfTime && !isGone(ctl, me);
  const send = async (a: Parameters<GameCtl["dispatch"]>[0]) => {
    try { return await ctl.dispatch(a); } catch { return { ok: false }; }
  };

  const choose = async (o: string) => {
    if (!open) return;
    play("creak");
    setTap(o);
    setWalking(false);
    const r = await send({ type: "answer", by: me, choice: o });
    if (r && !r.ok) setTap(null);
  };
  const lifeline = async (kind: Lifeline) => {
    if (!open || busy) return;
    play("lifeline");
    setBusy(true);
    await send({ type: "lifeline", by: me, kind });
    setBusy(false);
  };
  const walkAway = async () => {
    if (!open) return;
    play("walkDown");
    setWalking(false);
    await send({ type: "walk", by: me });
  };

  const banked = pointsAt(s.rung - 1);
  return (
    <>
      <dl className="tr-stats m-0">
        <div><dt>Worth</dt><dd>{pts(pointsAt(s.rung))}</dd></div>
        <div><dt>If you slip</dt><dd>{pts(ledgePoints(s.rung - 1))}</dd></div>
        <div><dt>Locked in</dt><dd>{s.answeredCount}</dd></div>
      </dl>
      <TrQuestion q={q} pick={pick} hidden={c.hidden} poll={c.poll} onPick={choose} disabled={!open} />
      {pick !== null ? (
        <p className="party-status" role="status">Locked in. Waiting for the others.</p>
      ) : outOfTime ? (
        <p className="party-status" role="status">Time!</p>
      ) : (
        <>
          <TrLifelines c={c} swapReady={s.swapReady} disabled={busy} onUse={lifeline} />
          {walking ? (
            <div className="tr-walk" role="group" aria-label="Walk away?">
              <p className="m-0">Walk away with {pts(banked)} points? Your climb ends here.</p>
              <div className="tr-actions">
                <PixelButton variant="gold" onClick={walkAway}>Walk away</PixelButton>
                <PixelButton variant="alt" onClick={() => setWalking(false)}>Keep climbing</PixelButton>
              </div>
            </div>
          ) : (
            <PixelButton variant="alt" className="tr-walk-btn" onClick={() => setWalking(true)}>Walk away with {pts(banked)}</PixelButton>
          )}
        </>
      )}
    </>
  );
}

const isGone = (ctl: GameCtl, me: string) => !!ctl.gone?.includes(me);

/** A player whose climb is over, while the others answer. */
function OutCard({ c, points }: { c: Climber; points: number }) {
  const line = c.status === "fell" ? `You fell with ${pts(points)}` : c.status === "walked" ? `You walked with ${pts(points)}` : `You reached the top with ${pts(points)}`;
  return (
    <section className={`tr-end ${c.status === "top" ? "won" : c.status === "fell" ? "cold" : ""}`}>
      <p className="tr-end-tag m-0">YOUR CLIMB IS OVER</p>
      <h2>{line}</h2>
      <p className="m-0">Watch the others climb.</p>
    </section>
  );
}

/** This player's line on the reveal. */
function MyReveal({ c, fell, missed, points }: { c: Climber; fell: boolean; missed: boolean; points: number }) {
  const line = missed ? `Wrong. You lost a life: ${livesLine(c.lives ?? 1)}. You keep climbing on ${pts(points)}.`
    : fell ? (points ? `You fell to the ledge with ${pts(points)}.` : "You fell. No ledge under you yet, so 0 points.")
    : c.status === "top" ? `You reached the top with ${pts(points)}!`
    : c.status === "climbing" ? `Right! ${pts(points)} points.`
    : c.status === "walked" ? `You walked with ${pts(points)}.`
    : `You fell with ${pts(points)}.`;
  const tone = fell || missed || c.status === "fell" ? "bad" : c.status === "walked" ? "" : "good";
  return <p className={`trr-mine ${tone}`} role="status">{line}</p>;
}

/** "2 lives left", "1 life left". */
const livesLine = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;

/** Game over: the winner, then everyone by points. */
export function TopRungRoomResults({ ctl, onAgain, onRematch }: { setup: GameSetup; ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as TRView;
  const me = ctl.me;
  const rows = trRanked(s);
  const headline = trHeadline(s);
  const tie = headline === "It's a tie!";
  const word: Record<Climber["status"], string> = { climbing: "", fell: "fell", walked: "walked", top: "top" };
  return (
    <PixelShell world="ladder">
      <div className="party-page trr-page">
        <section className={`px-box pk-card pk-winner ${tie ? "" : "px-confetti"}`}>
          <p className="pk-sub">Top Rung</p>
          <h2>{headline}</h2>
          {tie
            ? <p>{rows.filter((r) => r.place === 1).map((r) => r.name).join(" and ")}</p>
            : <p>{pts(rows[0]?.points ?? 0)} points</p>}
        </section>
        <section className="px-box pk-card" aria-label="Final scores">
          <h3 className="pk-sub">Final scores</h3>
          <ol className="pk-final">
            {rows.map((r) => (
              <li key={r.name} className={`${r.place === 1 ? "top" : ""} ${r.name === me ? "me" : ""} ${ctl.gone?.includes(r.name) ? "is-gone" : ""}`}>
                <span className="rk">{r.place}</span>
                <Sprite sprite={playerSprite(s.players.indexOf(r.name))} size={20} />
                <span className="name">{r.name}{word[r.status] && <em className="trr-st"> {word[r.status]}</em>}</span>
                <b>{pts(r.points)}</b>
              </li>
            ))}
          </ol>
        </section>
        <PartyActions onAgain={onAgain} onRematch={onRematch} />
      </div>
    </PixelShell>
  );
}
