"use client";

// Stat Bluff in a room: write a believable lie for a true fact's blank, find the truth among everyone's lies, then see
// who wrote each lie and who fell for it. During the reveal, tap the funniest lie. The final round counts double.
import { useEffect, useRef, useState } from "react";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import { ranked } from "../../topicDraft/formats/degrees";
import { MAX_LIE, TRUTH, type BluffRound, type BluffView as View } from "../../topicDraft/formats/bluff";
import { own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, WaitingForHost } from "./partyBits";
import { filled, headline, revealRows, SCORING, sbClock, step } from "./bluffBoard";

export function StatBluffView({ ctl }: { ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as View;
  const me = ctl.me ?? "";
  const gone = ctl.gone ?? [];
  const seated = s.players.includes(me);
  const here = s.players.filter((p) => !gone.includes(p));
  const card = s.cards[s.round]!;
  const clock = sbClock(s);
  const last = s.phase === "reveal" ? s.history[s.history.length - 1] : undefined;
  const host = canMoveOn(ctl);
  const locked = s.fixed.includes(me);
  // A host who is playing picks first: an answer that won't strike is the truth.
  const canStrike = host && !!ctl.online && (!seated || s.myPick !== null);
  const [draft, setDraft] = useState("");
  const [refused, setRefused] = useState<string | null>(null);

  const seen = useRef("");
  useEffect(() => {
    const now = `${s.round}.${s.phase}`;
    if (seen.current && seen.current !== now) play(s.phase === "reveal" ? (own(last?.gained ?? {}, me) ? "win" : "reveal") : "pick");
    seen.current = now;
    if (s.phase === "write") { setDraft(""); setRefused(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.round, s.phase]);
  useEffect(() => { window.scrollTo(0, 0); }, [s.phase, s.round]);

  const send = async () => {
    const t = draft.trim();
    if (!t) return;
    setRefused(null);
    const r = await ctl.dispatch({ type: "answer", by: me, text: t });
    if (r && !r.ok) setRefused(r.error ?? "Try another lie");
  };

  return (
    <PixelShell world="bluff">
      <div className={`party-page dg-page pl-page sb-page ${seated ? "" : "tv"}`}>
        <header className="party-sign sb-sign">
          <div>
            <p className="eyebrow">Stat Bluff · {s.final ? "Final round · double points" : `Round ${s.round + 1} of ${s.total}`}</p>
            <h1>{step(s)}</h1>
          </div>
          {clock && <PartyClock deadline={clock.deadline} offset={ctl.offset} total={clock.total} />}
        </header>

        <section className="pl-card sb-card" aria-label="The fact">
          <p className="pl-kind">{card.num ? "Fill in the number" : "Fill in the blank"}</p>
          <p className="pl-text">{last && !last.calledOff ? filled(last) : card.text}</p>
        </section>

        {s.phase === "write" && (
          <>
            {seated && (
              <form className="pl-write" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                <label htmlFor="sb-lie" className="sr-only">Your lie</label>
                <input id="sb-lie" className="sb-input" value={draft} maxLength={MAX_LIE} inputMode={card.num ? "decimal" : "text"} autoComplete="off" placeholder={s.mine ? "Change your lie" : card.num ? "A believable number" : "A believable lie"} onChange={(e) => { setDraft(e.target.value); setRefused(null); }} />
                <div className="pl-write-row">
                  <span className="pl-count">{draft.length}/{MAX_LIE}</span>
                  <PixelButton variant="gold" type="submit" disabled={!draft.trim()}>{s.mine ? "Change it" : "Send it"}</PixelButton>
                </div>
                {refused && <p className="sb-refused" role="alert">{refused}</p>}
              </form>
            )}
            {s.mine && <p className="pl-mine">Your lie: <b>{s.mine}</b></p>}
            <p className="party-status" role="status">{seated && !s.mine ? "Make it sound true: you score for everyone who falls for it. " : ""}{s.wrote.filter((p) => here.includes(p)).length} of {here.length} lied</p>
          </>
        )}

        {s.phase === "pick" && (
          <>
            <ol className="pl-answers" aria-label="Which one is true?">
              {s.entries.map((e, i) => {
                const yours = s.mineAt === i;
                return (
                  <li key={i} className="pl-answer-row">
                    <button type="button" className={`pl-answer ${s.myPick === i ? "on" : ""} ${e.struck ? "struck" : ""}`} disabled={!seated || yours || e.struck || locked} aria-pressed={s.myPick === i} onClick={() => ctl.dispatch({ type: "choose", by: me, cell: i })}>
                      <span className="t">{e.text}</span>
                      {(yours || e.struck) && <span className="tag">{e.struck ? "Struck out" : "Your lie"}</span>}
                    </button>
                    {canStrike && !e.struck && !yours && s.myPick !== i && <button type="button" className="pl-strike" aria-label={`Strike out "${e.text}"`} onClick={() => ctl.dispatch({ type: "strike", by: me, cell: i })}>Strike</button>}
                  </li>
                );
              })}
            </ol>
            <p className="party-status" role="status">{seated ? (locked ? "Your pick is locked in. " : s.myPick !== null ? (host && ctl.online ? "Picked. You can switch until you strike a lie out. " : "Picked, but you can still switch. ") : "Tap the one you think is true. ") : ""}{s.picked.filter((p) => here.includes(p)).length} of {here.length} picked</p>
          </>
        )}

        {last && <Reveal s={s} r={last} me={me} seated={seated} onLaugh={(i) => ctl.dispatch({ type: "choose", by: me, cell: i })} />}
        {last && <Scores s={s} me={me} />}
        {last && (host
          ? <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "next", by: me })}>{s.round + 1 >= s.total ? "Final scores >" : "Next fact >"}</PixelButton>
          : <WaitingForHost ctl={ctl} />)}
        {seated && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

const andList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");

function Reveal({ s, r, me, seated, onLaugh }: { s: View; r: BluffRound; me: string; seated: boolean; onLaugh: (at: number) => void }) {
  const gain = own(r.gained, me) ?? 0;
  return (
    <section className="px-box dg-card pl-reveal sb-reveal" aria-label="The reveal">
      <h2 className="dg-title" role="status">{headline(r)}</h2>
      {r.calledOff && <p className="dg-msg">Fewer than two lies came in, so there was nothing to pick from. Nobody scores.</p>}
      {!r.calledOff && (
        <>
          <ol className="pl-results sb-results">
            {revealRows(r).map((row) => {
              const at = r.order.indexOf(row.writer ?? TRUTH);
              const canLaugh = seated && row.writer !== null && !row.writers.includes(me) && !row.struck;
              return (
                <li key={row.writer ?? "truth"} className={`${row.writer === null ? "truth" : ""} ${row.struck ? "struck" : ""} ${row.writers.includes(me) ? "me" : ""} ${row.funniest ? "top" : ""}`}>
                  <span className="t">{row.struck ? "Struck out by the host" : row.text}</span>
                  <span className="by">
                    {row.writer === null ? "THE TRUTH" : `${andList(row.writers.map((w) => (w === me ? `${w} (you)` : w)))}'s lie`}
                    {" · "}{row.fell.length ? `${row.writer === null ? "found by" : "fooled"} ${andList(row.fell)}` : row.writer === null ? "nobody found it" : "fooled nobody"}
                  </span>
                  {row.gained > 0 && <b>+{row.gained}</b>}
                  {canLaugh && <button type="button" className={`sb-laugh ${s.myLaugh === at ? "on" : ""}`} aria-pressed={s.myLaugh === at} onClick={() => onLaugh(at)}>{s.myLaugh === at ? "Funniest!" : "Funniest?"}</button>}
                </li>
              );
            })}
          </ol>
          <p className="dg-msg">{SCORING}{r.times > 1 ? " Final round: all doubled." : ""}</p>
          {s.laughed > 0 && <p className="dg-msg">{s.laughed} {s.laughed === 1 ? "laugh" : "laughs"} so far. The funniest lie is counted when the host moves on.</p>}
        </>
      )}
      {seated && !r.calledOff && <p className="dg-msg">{gain ? `+${gain} for you so far.` : "No points for you yet this round."}</p>}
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

export function StatBluffResults({ ctl, onAgain, onRematch }: { ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as View;
  const first = ranked(s).filter((r) => r.place === 1);
  // The best lies: the one that fooled the most each round, and every funniest pick.
  const best = s.history.flatMap((r) => {
    if (r.calledOff) return [];
    const rows = revealRows(r).filter((x) => x.writer !== null && !x.struck && (x.funniest || x.fell.length > 0));
    const most = Math.max(0, ...rows.map((x) => x.fell.length));
    return rows.filter((x) => x.funniest || (most > 0 && x.fell.length === most)).map((x) => ({ fact: filled(r), ...x }));
  });
  return (
    <PixelShell world="bluff">
      <div className="party-page dg-page pl-page sb-page">
        <section className={`px-box dg-card dg-winner ${first.length === 1 ? "px-confetti" : ""}`}>
          <p className="dg-eyebrow">Stat Bluff · final scores</p>
          <h2 role="status">{first.length === 1 ? `${first[0]!.name} wins!` : "It's a tie!"}</h2>
          <p className="dg-msg">{first.map((r) => r.name).join(" and ")} on {first[0]?.points ?? 0}</p>
        </section>
        <Scores s={s} me={ctl.me} />
        {best.length > 0 && (
          <section className="px-box dg-card" aria-label="Best lies">
            <p className="dg-eyebrow">The best lies</p>
            <ol className="pl-best">
              {best.map((b, i) => <li key={i}><span>{b.fact}</span><b>“{b.text}”</b><span>{andList(b.writers)}{b.fell.length ? ` fooled ${b.fell.length}` : ""}{b.funniest ? " · funniest" : ""}</span></li>)}
            </ol>
          </section>
        )}
        <PartyActions onAgain={onAgain} onRematch={onRematch} again="New facts" />
      </div>
    </PixelShell>
  );
}
