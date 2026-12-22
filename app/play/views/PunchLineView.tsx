"use client";

// Punch Line in a room: write the funniest answer to a card, vote for the best one with no names showing, then see
// who wrote what. Every third card is about the people in the room: name someone, and match the room to score.
import { useEffect, useRef, useState } from "react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { Sprite } from "../../components/pixel/Sprite";
import { useSound } from "../../components/SoundProvider";
import { ranked } from "../../topicDraft/formats/degrees";
import { MAX_ANSWER, WHO_POINTS, type PunchRound, type PunchView as View } from "../../topicDraft/formats/punchline";
import { own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, playerSprite, WaitingForHost } from "./partyBits";
import { answerRows, headline, plClock, SCORING, step, tally } from "./punchBoard";

export function PunchLineView({ ctl }: { ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as View;
  const me = ctl.me ?? "";
  const gone = ctl.gone ?? [];
  const seated = s.players.includes(me);
  const here = s.players.filter((p) => !gone.includes(p));
  const card = s.cards[s.round]!;
  const clock = plClock(s);
  const last = s.phase === "reveal" ? s.history[s.history.length - 1] : undefined;
  const host = canMoveOn(ctl);
  const [draft, setDraft] = useState("");

  const seen = useRef("");
  useEffect(() => {
    const now = `${s.round}.${s.phase}`;
    if (seen.current && seen.current !== now) play(s.phase === "reveal" ? (own(last?.gained ?? {}, me) ? "win" : "reveal") : "pick");
    seen.current = now;
    if (s.phase === "write") setDraft("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.round, s.phase]);
  useEffect(() => { window.scrollTo(0, 0); }, [s.phase, s.round]);

  const send = () => { const t = draft.trim(); if (t) ctl.dispatch({ type: "answer", by: me, text: t }); };

  return (
    <PixelShell world="punchline">
      <div className={`party-page dg-page pl-page ${seated ? "" : "tv"}`}>
        <header className="party-sign pl-sign">
          <div>
            <p className="eyebrow">Punch Line · Round {s.round + 1} of {s.total}</p>
            <h1>{step(s)}</h1>
          </div>
          {clock && <PartyClock deadline={clock.deadline} offset={ctl.offset} total={clock.total} />}
        </header>

        <section className={`pl-card ${card.kind}`} aria-label="The card">
          <p className="pl-kind">{card.kind === "who" ? "About the room" : "Finish it"}</p>
          <p className="pl-text">{card.text}</p>
        </section>

        {s.phase === "write" && (
          <>
            {seated && (
              <form className="pl-write" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <label htmlFor="pl-answer" className="sr-only">Your answer</label>
                <textarea id="pl-answer" value={draft} maxLength={MAX_ANSWER} rows={2} placeholder={s.mine ? "Change your answer" : "Write something funny"} onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); send(); } }} />
                <div className="pl-write-row">
                  <span className="pl-count">{draft.length}/{MAX_ANSWER}</span>
                  <PixelButton variant="gold" type="submit" disabled={!draft.trim()}>{s.mine ? "Change it" : "Send it"}</PixelButton>
                </div>
              </form>
            )}
            {s.mine && <p className="pl-mine">Your answer: <b>{s.mine}</b></p>}
            <p className="party-status" role="status">{seated && !s.mine ? "Nobody will know it's yours until the round ends. " : ""}{s.wrote.filter((p) => here.includes(p)).length} of {here.length} answered</p>
          </>
        )}

        {s.phase === "vote" && card.kind === "answer" && (
          <>
            <ol className="pl-answers" aria-label="The answers">
              {s.entries.map((e, i) => {
                const yours = s.mineAt === i;
                return (
                  <li key={i} className="pl-answer-row">
                    <button type="button" className={`pl-answer ${s.myPick === i ? "on" : ""} ${e.struck ? "struck" : ""}`} disabled={!seated || yours || e.struck} aria-pressed={s.myPick === i} onClick={() => ctl.dispatch({ type: "choose", by: me, cell: i })}>
                      <span className="t">{e.text}</span>
                      {(yours || e.struck) && <span className="tag">{e.struck ? "Struck out" : "Yours"}</span>}
                    </button>
                    {host && ctl.online && !e.struck && <button type="button" className="pl-strike" aria-label={`Strike out "${e.text}"`} onClick={() => ctl.dispatch({ type: "strike", by: me, cell: i })}>Strike</button>}
                  </li>
                );
              })}
            </ol>
            <p className="party-status" role="status">{seated ? (s.myPick !== null ? "Voted, but you can still switch. " : "Tap your favourite. ") : ""}{s.voted.filter((p) => here.includes(p)).length} of {here.length} voted</p>
          </>
        )}

        {s.phase === "vote" && card.kind === "who" && (
          <>
            {seated && (
              <div className="pl-people" role="group" aria-label="Name someone">
                {s.players.filter((p) => p !== me && !gone.includes(p)).map((p) => (
                  <button key={p} type="button" className={`pl-person ${s.myName === p ? "on" : ""}`} aria-pressed={s.myName === p} onClick={() => ctl.dispatch({ type: "accuse", by: me, target: p })}>
                    <Sprite sprite={playerSprite(s.players.indexOf(p))} size={32} />
                    <span className="n">{p}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="party-status" role="status">{seated ? (s.myName ? "Picked, but you can still switch. " : `Pick who the room will pick for +${WHO_POINTS}. `) : ""}{s.voted.filter((p) => here.includes(p)).length} of {here.length} picked</p>
          </>
        )}

        {last && <Reveal s={s} r={last} me={me} />}
        {last && <Scores s={s} me={me} />}
        {last && (host
          ? <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "next", by: me })}>{s.round + 1 >= s.total ? "Final scores >" : "Next card >"}</PixelButton>
          : <WaitingForHost ctl={ctl} />)}
        {seated && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

const andList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");

function Reveal({ s, r, me }: { s: View; r: PunchRound; me: string }) {
  const gain = own(r.gained, me) ?? 0;
  return (
    <section className="px-box dg-card pl-reveal" aria-label="The results">
      <h2 className="dg-title" role="status">{headline(r)}</h2>
      {r.calledOff && <p className="dg-msg">Fewer than two answers came in, so there was nothing to vote on. Nobody scores.</p>}
      {!r.calledOff && r.card.kind === "answer" && (
        <>
          <ol className="pl-results">
            {answerRows(r).map((row) => (
              <li key={row.author} className={`${row.top ? "top" : ""} ${row.struck ? "struck" : ""} ${row.author === me ? "me" : ""}`}>
                <span className="t">{row.struck ? "Struck out by the host" : row.text}</span>
                <span className="by">{row.author}{row.author === me ? " (you)" : ""} · {row.votes} vote{row.votes === 1 ? "" : "s"}</span>
                {row.gained > 0 && <b>+{row.gained}</b>}
              </li>
            ))}
          </ol>
          <p className="dg-msg">{SCORING}</p>
        </>
      )}
      {!r.calledOff && r.card.kind === "who" && (
        <ol className="dg-scores">
          {[...tally(r.votes)].sort((a, b) => b[1] - a[1]).map(([p, n]) => (
            <li key={p} className={p === me ? "me" : ""}><span className="n">{p}{p === me ? " (you)" : ""}</span><b>{n} vote{n === 1 ? "" : "s"}</b></li>
          ))}
        </ol>
      )}
      {!r.calledOff && r.card.kind === "who" && r.top.length > 0 && <p className="dg-msg">{Object.keys(r.gained).length ? `${andList(Object.keys(r.gained))} matched the room for +${WHO_POINTS}.` : "Nobody matched the room."}</p>}
      {s.players.includes(me) && !r.calledOff && <p className="dg-msg">{gain ? `+${gain} for you.` : "No points for you this round."}</p>}
    </section>
  );
}

function Scores({ s, me }: { s: View; me: string | null }) {
  return (
    <section className="px-box dg-card pl-scores" aria-label="Scores">
      <p className="dg-eyebrow">Scores</p>
      <ol className="dg-scores">
        {ranked(s).map((r) => <li key={r.name} className={r.name === me ? "me" : ""}><span className="pl">#{r.place}</span><span className="n">{r.name}{r.name === me ? " (you)" : ""}</span><b>{r.points}</b></li>)}
      </ol>
    </section>
  );
}

export function PunchLineResults({ ctl, onAgain, onRematch }: { ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as View;
  const first = ranked(s).filter((r) => r.place === 1);
  const best = s.history.flatMap((r) => (r.card.kind === "answer" && !r.calledOff ? answerRows(r).filter((x) => x.top && !x.struck).map((x) => ({ card: r.card.text, ...x })) : []));
  return (
    <PixelShell world="punchline">
      <div className="party-page dg-page pl-page">
        <section className={`px-box dg-card dg-winner ${first.length === 1 ? "px-confetti" : ""}`}>
          <p className="dg-eyebrow">Punch Line · final scores</p>
          <h2 role="status">{first.length === 1 ? `${first[0]!.name} wins!` : "It's a tie!"}</h2>
          <p className="dg-msg">{first.map((r) => r.name).join(" and ")} on {first[0]?.points ?? 0}</p>
        </section>
        <Scores s={s} me={ctl.me} />
        {best.length > 0 && (
          <section className="px-box dg-card" aria-label="Best answers">
            <p className="dg-eyebrow">The best answers</p>
            <ol className="pl-best">
              {best.map((b, i) => <li key={i}><span>{b.card}</span><b>{b.text}</b><span>{b.author}</span></li>)}
            </ol>
          </section>
        )}
        <PartyActions onAgain={onAgain} onRematch={onRematch} again="New cards" />
      </div>
    </PixelShell>
  );
}
