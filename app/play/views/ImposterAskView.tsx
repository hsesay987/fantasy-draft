"use client";

import { useEffect, useRef, useState } from "react";
import * as IM from "../../topicDraft/formats/imposter";
import { cleanAnswer } from "../../topicDraft/imposter/asks";
import { PixelBox, PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { Sprite } from "../../components/pixel/Sprite";
import { WorldScene } from "../../components/pixel/WorldScene";
import { useSound } from "../../components/SoundProvider";
import { DrinkCard, LeaveGame, PartyActions, PartyClock, playerSprite, WaterLine } from "./partyBits";
import { has, own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import type { GameSetup } from "../types";
import { teamsFor } from "../teamStandings";
import { TeamBoard } from "./TeamBoard";
import { ENVELOPE, MaskedPlayer, SCENE, VENETIAN } from "./ballBits";

const shown = (a: string | undefined) => (a ? a : "no answer");

/** One round's answers on the dance card. With `odd`, that player's line is marked (the results screen). */
function AnswerCard({ title, question, answers, players, seat, odd }: { title: string; question: string; answers: Record<string, string>; players: string[]; seat: (p: string) => number; odd?: string }) {
  return (
    <section className="ball-dance" aria-label={title}>
      <h2>{title}</h2>
      {question && <p className="ask-q">{question}</p>}
      <ol className="ball-clues">
        {players.map((p) => (
          <li key={p} className={odd === p ? "odd" : undefined}>
            <MaskedPlayer seat={seat(p)} size={20} />
            <span className="who">{p}</span>
            <span className="said">{shown(own(answers, p))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Imposter question mode on a phone. While answering, your question is in the sealed invitation (the imposter's is a
 * different one and they aren't told). Then the answers are read out next to the real question, the room talks it
 * over, and after the last question everyone votes.
 */
export function ImposterAskView({ ctl }: { setup: GameSetup; ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as IM.ImposterState;
  const me = ctl.me ?? "";
  const seated = s.players.includes(me);
  const r = IM.askRound(s);
  const ask = s.asks?.[r];
  const round = s.answers?.[r] ?? {};
  const mine = own(round, me);
  const gone = ctl.gone ?? [];
  const here = s.players.filter((p) => !gone.includes(p));
  const seat = (p: string) => Math.max(0, s.players.indexOf(p));
  const myVote = own(s.votes, me);
  const isHost = !!ctl.host && ctl.host === (ctl.seat ?? ctl.me);
  // The server only names the imposter to the imposter, once the first answers are read out.
  const toldImposter = seated && s.imposter === me;
  const [peek, setPeek] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);
  // A new round: close the card and clear the box.
  useEffect(() => { setPeek(false); setText(""); setError(null); }, [r]);
  const phase = useRef(s.phase);
  useEffect(() => {
    if (phase.current !== s.phase && s.phase === "talk") play("reveal");
    phase.current = s.phase;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase]);

  const send = () => {
    if (!ask) return;
    const clean = cleanAnswer(ask.kind, text);
    if (clean == null) return setError(ask.kind === "number" ? "Type a number." : "Type an answer.");
    setError(null);
    ctl.dispatch({ type: "answer", by: me, text: clean });
  };

  const phaseMs = s.phase === "answer" ? IM.ANSWER_MS : s.phase === "talk" ? IM.talkMs(s) : IM.VOTE_MS;
  const answered = here.filter((p) => has(round, p)).length;
  const readyCount = here.filter((p) => s.ready?.includes(p)).length;
  const heading = s.phase === "answer" ? `Question ${r + 1} of ${s.rounds}` : s.phase === "talk" ? (s.talk === false ? "Read the answers" : "Talk it out") : "Who's the imposter?";
  const earlier = (s.answers ?? []).slice(0, s.phase === "vote" ? s.answers!.length : r);

  return (
    <PixelShell world="ball">
      <div className="party-page">
        <header className="party-sign ball-sign">
          <div>
            <p className="eyebrow">Imposter · Questions</p>
            <h1>{heading}</h1>
          </div>
          <PartyClock deadline={s.phaseAt + phaseMs} offset={ctl.offset} total={phaseMs} />
        </header>

        <WorldScene world="ball" actors={[]} labels={false} track={false} caption={SCENE} />

        {s.phase === "answer" && r === 0 && <p className="ball-rule">One player has a different question and doesn&apos;t know it. Answer honestly, then see who doesn&apos;t fit.</p>}

        {s.phase === "answer" && seated && ask && (
          <button type="button" onClick={() => setPeek((p) => !p)} aria-pressed={peek} className="ball-card">
            {peek ? (
              <span className="txt"><b className="ask-b">{ask.crew}</b><span className="sub">Answer with {ask.kind === "number" ? "a number" : "a word or two"}. Tap to hide.</span></span>
            ) : (
              <>
                <span className="seal"><Sprite sprite={ENVELOPE} size={64} /></span>
                <span className="txt"><b>Tap to see your question</b><span className="sub">Keep your screen hidden</span></span>
              </>
            )}
          </button>
        )}

        {s.phase === "answer" && seated && ask && (
          mine == null ? (
            <div>
              <div className="px-term ball-term">
                <div className="in">
                  <span aria-hidden>&gt;</span>
                  <input maxLength={ask.kind === "number" ? 12 : 30} inputMode={ask.kind === "number" ? "decimal" : "text"} autoComplete="off" placeholder={ask.kind === "number" ? "A number" : "A word or two"}
                    value={text} onChange={(e) => { setText(e.target.value); setError(null); }} onKeyDown={(e) => e.key === "Enter" && send()} aria-label="Your answer" enterKeyHint="send" />
                </div>
                <PixelButton variant="gold" onClick={send} disabled={!text.trim()} aria-label="Send answer">Send</PixelButton>
              </div>
              {error && <p role="alert" className="ball-err">{error}</p>}
            </div>
          ) : (
            <p className="ball-wait">You said {shown(mine)}. {answered} of {here.length} answered…</p>
          )
        )}
        {s.phase === "answer" && !seated && <p className="ball-wait">Answering on the phones: {answered} of {here.length}</p>}

        {s.phase === "talk" && ask && (
          <>
            {toldImposter && ask.odd && <p className="ball-alert">Your question was different: &ldquo;{ask.odd}&rdquo; You&apos;re the imposter. Make your answer fit.</p>}
            <AnswerCard title="The answers" question={ask.crew} answers={round} players={s.players} seat={seat} />
            {seated && (
              s.ready?.includes(me)
                ? <p className="ball-wait">{s.talk === false ? "Ready" : "Done talking"}: {readyCount} of {here.length}</p>
                : <PixelButton variant="gold" className="w-[calc(100%-8px)]" onClick={() => ctl.dispatch({ type: "next", by: me })}>{s.talk === false ? "Ready" : "Done talking"}</PixelButton>
            )}
            {isHost && <PixelButton variant="alt" className="w-[calc(100%-8px)]" onClick={() => ctl.dispatch({ type: "skipTalk", by: me })}>{r + 1 < s.rounds ? "Next question" : "Go to the vote"}</PixelButton>}
          </>
        )}

        {earlier.length > 0 && earlier.map((ans, i) => (
          <AnswerCard key={i} title={`Question ${i + 1}`} question={s.asks?.[i]?.crew ?? ""} answers={ans} players={s.players} seat={seat} />
        ))}

        {s.phase === "vote" && !seated && <p className="ball-wait">Voting on the phones: {here.filter((p) => has(s.votes, p)).length} of {here.length} voted</p>}
        {s.phase === "vote" && seated && (
          <PixelBox as="section" pad={false} className="ball-panel">
            <div className="top">
              <h2>{myVote ? "Vote locked in" : "Vote for the imposter"}</h2>
              <p className="hint">{here.filter((p) => has(s.votes, p)).length} of {here.length} voted</p>
            </div>
            <div className="ball-grid">
              {s.players.filter((p) => p !== me).map((p) => (
                <button key={p} type="button" disabled={!!myVote} aria-pressed={myVote === p} onClick={() => ctl.dispatch({ type: "accuse", by: me, target: p })} className={`ball-opt ${myVote === p ? "on" : ""} ${gone.includes(p) ? "is-gone" : ""}`}>
                  <MaskedPlayer seat={seat(p)} />
                  <span className="name">{p}</span>
                  {gone.includes(p) && <span className="sr-only">left</span>}
                </button>
              ))}
            </div>
          </PixelBox>
        )}

        {s.drinks && <WaterLine />}
        {s.drinks && <DrinkCard calls={s.drinks.calls} seq={s.drinks.seq} game={s.startedAt} names={s.players} />}
        {ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

/** Masks off: who had the odd question, both questions each round, every answer, and the votes. */
export function ImposterAskResults({ setup, ctl, onAgain, onRematch }: { setup: GameSetup; ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as IM.ImposterState;
  const teams = teamsFor(setup, s.players);
  const seat = (p: string) => Math.max(0, s.players.indexOf(p));
  const how = s.caught ? `${s.imposter} was voted out.` : Object.keys(s.votes).length ? `The vote missed. ${s.imposter} got away.` : `${s.imposter} got away.`;
  return (
    <PixelShell world="ball">
      <div className="party-page">
        <WorldScene world="ball" actors={[]} labels={false} track={false} caption={SCENE} />
        <div className="party-sign ball-sign px-confetti" style={{ display: "block", textAlign: "center" }}>
          <p className="eyebrow">Imposter · Questions</p>
          <h1>{s.winner === "imposter" ? "The imposter wins" : "The crew wins"}</h1>
          <p className="m-0 mt-1">{how}</p>
        </div>
        <PixelBox as="section" pad={false} className="ball-reveal">
          <span className="ball-unmask">
            <Sprite sprite={playerSprite(seat(s.imposter))} size={56} />
            <span className="fallen"><Sprite sprite={VENETIAN} size={36} /></span>
          </span>
          <div className="txt">
            <p className="lab">Under the mask</p>
            <p className="big">{s.imposter}</p>
          </div>
        </PixelBox>
        {(s.answers ?? []).map((ans, i) => {
          const a = s.asks?.[i];
          if (!a) return null;
          return (
            <div key={i}>
              <AnswerCard title={`Question ${i + 1}`} question={a.crew} answers={ans} players={s.players} seat={seat} odd={s.imposter} />
              <p className="ball-rule">{s.imposter}&apos;s question: {a.odd}</p>
            </div>
          );
        })}
        <PixelBox as="section" pad={false} className="ball-panel">
          <div className="top"><h2>Votes</h2></div>
          <ul className="ball-votes">
            {Object.entries(s.votes).map(([by, t]) => (
              <li key={by}>
                <MaskedPlayer seat={seat(by)} />
                <span className="name">{by}</span>
                <span className={`t ${t === s.imposter ? "hit" : ""}`}>{t}</span>
              </li>
            ))}
            {!Object.keys(s.votes).length && <li><span className="name" style={{ gridColumn: "1 / -1", maxWidth: "none" }}>It ended before the vote.</span></li>}
          </ul>
        </PixelBox>
        {teams && <PixelBox as="section" pad={false} className="ball-panel"><div className="top"><h2>Teams</h2></div><TeamBoard points={s.points} teams={teams} me={ctl.me} /></PixelBox>}
        <PartyActions onAgain={onAgain} onRematch={onRematch} />
        {s.drinks && <WaterLine />}
        {s.drinks && <DrinkCard calls={s.drinks.calls} seq={s.drinks.seq} game={s.startedAt} names={s.players} />}
      </div>
    </PixelShell>
  );
}
