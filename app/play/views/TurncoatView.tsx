"use client";

// Turncoat in a room: pick a side in secret, read your card, argue out loud, then vote for whoever is faking.
// The stage puts every player on the side they are arguing, in that side's coat; at the reveal the turncoat's coat flips.
// Everyone's card and reminder look the same, so a glance at a phone gives nothing away.
import { useEffect, useRef } from "react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { Sprite } from "../../components/pixel/Sprite";
import { useSound } from "../../components/SoundProvider";
import { ranked } from "../../topicDraft/formats/degrees";
import { ESCAPE_POINTS, flip, SPOT_POINTS, type Side, type TurncoatRound, type TurncoatView as View } from "../../topicDraft/formats/turncoat";
import { own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, WaitingForHost } from "./partyBits";
import { coated, sideText, STEP, tcClock, tcSpeaker, verdict } from "./turncoatBoard";

const SIDES: Side[] = ["a", "b"];

export function TurncoatView({ ctl }: { ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as View;
  const me = ctl.me ?? "";
  const gone = ctl.gone ?? [];
  const seated = s.players.includes(me);
  const here = s.players.filter((p) => !gone.includes(p));
  const q = s.questions[s.round]!;
  const clock = tcClock(s);
  const speaker = tcSpeaker(s);
  const mine = own(s.picks, me);
  const faking = seated && s.turncoat === me;
  const argue = mine ? (faking ? flip(mine) : mine) : undefined;
  const last = s.phase === "reveal" ? s.history[s.history.length - 1] : undefined;
  const host = canMoveOn(ctl);

  const seen = useRef("");
  useEffect(() => {
    const now = `${s.round}.${s.phase}.${s.speaker}`;
    if (seen.current && seen.current !== now) play(s.phase === "reveal" ? (own(last?.gained ?? {}, me) ? "win" : "reveal") : "pick");
    seen.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.round, s.phase, s.speaker]);
  useEffect(() => { window.scrollTo(0, 0); }, [s.phase, s.round]);

  return (
    <PixelShell world="turncoat">
      <div className={`party-page dg-page tc-page ${seated ? "" : "tv"}`}>
        <header className="party-sign tc-sign">
          <div>
            <p className="eyebrow">Turncoat · Round {s.round + 1} of {s.total}</p>
            <h1>{STEP[s.phase]}</h1>
          </div>
          {clock && <PartyClock deadline={clock.deadline} offset={ctl.offset} total={clock.total} />}
        </header>

        <section className="tc-q" aria-label="The question"><p>{q.q}</p></section>

        {s.phase === "pick" && (
          <>
            <div className="tc-sides" role="group" aria-label="Pick a side">
              {SIDES.map((side) => (
                <button key={side} type="button" className={`tc-side ${side} ${mine === side ? "on" : ""}`} disabled={!seated} aria-pressed={mine === side} onClick={() => ctl.dispatch({ type: "vote", by: me, side })}>
                  {sideText(q, side)}
                </button>
              ))}
            </div>
            <p className="party-status" role="status">{seated ? (mine ? "Locked in, but you can still switch. " : "Pick what you really think. It stays secret. ") : ""}{s.picked.filter((p) => here.includes(p)).length} of {here.length} picked</p>
          </>
        )}

        {s.phase === "role" && (
          <section className="px-box dg-card tc-card" aria-label="Your secret card" role="status">
            {argue ? (
              <>
                <p className="dg-eyebrow">For your eyes only</p>
                <h2 className="dg-title">{faking ? "You're the turncoat" : "You're telling the truth"}</h2>
                <p className="tc-argue">Argue: <b>{sideText(q, argue)}</b></p>
                <p className="dg-msg">{faking ? "You don't believe it. Don't let them see." : "It's what you picked. Make it sound real."}</p>
              </>
            ) : (
              <p className="dg-msg">{seated ? "You didn't pick in time, so you sit this argument out. Listen closely: you still vote." : "Everyone is reading their secret card. One of them has to argue the side they don't believe."}</p>
            )}
          </section>
        )}

        {/* A voter sees the sides on the vote buttons instead. */}
        {s.phase !== "pick" && s.phase !== "role" && !(s.phase === "vote" && seated) && !last?.calledOff && <Stage s={s} q={q} speaker={speaker} gone={gone} last={last} />}

        {speaker && (
          <section className="px-box dg-card tc-mic" aria-label="Who is speaking">
            <Sprite sprite={coated(s.players.indexOf(speaker), own(s.sides, speaker))} size={56} />
            <div>
              <h2 className="dg-title" role="status">{speaker === me ? "You're up!" : `${speaker} is up`}</h2>
              <p className="dg-msg">{speaker === me ? "Out loud: why " : "Making the case for "}<b>{sideText(q, own(s.sides, speaker) ?? "a")}</b>{speaker === me ? "?" : ""}</p>
            </div>
          </section>
        )}
        {speaker === me && seated && <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "spoke", by: me })}>I&apos;m done</PixelButton>}
        {s.phase === "open" && <p className="party-status" role="status">Everyone talk. Who doesn&apos;t mean it?</p>}
        {(s.phase === "case" || s.phase === "open") && seated && argue && speaker !== me && <p className="tc-reminder">You&apos;re arguing <b>{sideText(q, argue)}</b></p>}
        {(s.phase === "case" || s.phase === "open") && host && speaker !== me && (
          <PixelButton variant="alt" className="dg-next" onClick={() => ctl.dispatch({ type: "skipTalk", by: me })}>{s.phase === "open" ? "Go to the vote" : "Skip to the next speaker"}</PixelButton>
        )}

        {s.phase === "vote" && (
          <>
            {seated && (
              <div className="tc-votes" role="group" aria-label="Vote for the turncoat">
                {s.order.filter((p) => p !== me && !gone.includes(p)).map((p) => (
                  <button key={p} type="button" className={`tc-vote ${own(s.votes, me) === p ? "on" : ""}`} aria-pressed={own(s.votes, me) === p} onClick={() => ctl.dispatch({ type: "accuse", by: me, target: p })}>
                    <Sprite sprite={coated(s.players.indexOf(p), own(s.sides, p))} size={32} />
                    <span className="n">{p}</span>
                    <span className="said">{sideText(q, own(s.sides, p) ?? "a")}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="party-status" role="status">{seated ? (own(s.votes, me) ? "Voted, but you can still switch. " : faking ? "Vote for somebody else, and look sure about it. " : "Tap who you think is faking. ") : ""}{s.voted.filter((p) => here.includes(p)).length} of {here.length} voted</p>
          </>
        )}

        {last && <Reveal s={s} r={last} me={me} />}
        {last && <Scores s={s} me={me} />}
        {last && (host
          ? <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "next", by: me })}>{s.round + 1 >= s.total ? "Final scores >" : "Next question >"}</PixelButton>
          : <WaitingForHost ctl={ctl} />)}
        {seated && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

/** Two sides of a stage. Everyone stands where they argue; at the reveal the turncoat's coat flips to its real color. */
function Stage({ s, q, speaker, gone, last }: { s: View; q: { a: string; b: string }; speaker: string | null; gone: string[]; last?: TurncoatRound }) {
  return (
    <section className="tc-stage" aria-label="Who argues what">
      {SIDES.map((side) => (
        <div key={side} className={`tc-half ${side}`}>
          <p className="tc-banner">{sideText(q, side)}</p>
          <ul>
            {s.order.filter((p) => own(s.sides, p) === side).map((p) => {
              const i = s.players.indexOf(p), out = last?.turncoat === p;
              return (
                <li key={p} className={`${p === speaker ? "up" : ""} ${out ? "out" : ""} ${gone.includes(p) ? "is-gone" : ""}`}>
                  <span className="who">
                    <Sprite sprite={coated(i, side)} size={36} />
                    {out && <Sprite sprite={coated(i, flip(side))} size={36} className="real" />}
                  </span>
                  <span className="name">{p}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Reveal({ s, r, me }: { s: View; r: TurncoatRound; me: string }) {
  const { title, line } = verdict(r);
  const gain = own(r.gained, me) ?? 0;
  const voters = s.players.filter((p) => own(r.votes, p));
  return (
    <section className={`px-box dg-card ${r.caught ? "tc-caught" : ""}`} aria-label="The reveal">
      <h2 className="dg-title" role="status">{title}</h2>
      <p className="dg-msg">{line}</p>
      {!r.calledOff && (
        <>
          <ol className="dg-scores">
            {voters.map((p) => (
              <li key={p} className={p === me ? "me" : ""}>
                <span className="n">{p}{p === me ? " (you)" : ""} voted {own(r.votes, p)}</span>
                {own(r.votes, p) === r.turncoat && <b>+{SPOT_POINTS}</b>}
              </li>
            ))}
            {!r.caught && <li className={r.turncoat === me ? "me" : ""}><span className="n">{r.turncoat}{r.turncoat === me ? " (you)" : ""} got away</span><b>+{ESCAPE_POINTS}</b></li>}
          </ol>
          {voters.length === 0 && <p className="dg-msg">Nobody voted.</p>}
          {s.players.includes(me) && <p className="dg-msg">{gain ? `+${gain} for you.` : "No points for you this round."}</p>}
        </>
      )}
    </section>
  );
}

function Scores({ s, me }: { s: View; me: string | null }) {
  return (
    <section className="px-box dg-card tc-scores" aria-label="Scores">
      <p className="dg-eyebrow">Scores</p>
      <ol className="dg-scores">
        {ranked(s).map((r) => <li key={r.name} className={r.name === me ? "me" : ""}><span className="pl">#{r.place}</span><span className="n">{r.name}{r.name === me ? " (you)" : ""}</span><b>{r.points}</b></li>)}
      </ol>
    </section>
  );
}

export function TurncoatResults({ ctl, onAgain, onRematch }: { ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as View;
  const first = ranked(s).filter((r) => r.place === 1);
  return (
    <PixelShell world="turncoat">
      <div className="party-page dg-page tc-page">
        <section className={`px-box dg-card dg-winner ${first.length === 1 ? "px-confetti" : ""}`}>
          <p className="dg-eyebrow">Turncoat · final scores</p>
          <h2 role="status">{first.length === 1 ? `${first[0]!.name} wins!` : "It's a tie!"}</h2>
          <p className="dg-msg">{first.map((r) => r.name).join(" and ")} on {first[0]?.points ?? 0}</p>
        </section>
        <Scores s={s} me={ctl.me} />
        <section className="px-box dg-card" aria-label="The rounds">
          <p className="dg-eyebrow">The rounds</p>
          <ol className="tc-rounds">
            {s.history.map((r, i) => <li key={i}><b>{r.question.q}</b><span>{r.calledOff ? "Called off" : `${r.turncoat} was the turncoat and ${r.caught ? "got caught" : "got away"}`}</span></li>)}
          </ol>
        </section>
        <PartyActions onAgain={onAgain} onRematch={onRematch} again="New questions" />
      </div>
    </PixelShell>
  );
}
