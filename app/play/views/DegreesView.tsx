"use client";

// Six Degrees in a room: everyone links the same two people on their own phone. The phone builds the chain from the
// topic's records and the server checks it. Others show only how many links they finished in until the round ends.
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PixelButton, PixelShell } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import { ChainPicker, ChainSteps, ChainTarget, focusPicker, nameIn, pickNote } from "../../sixdegrees/ChainBoard";
import { DegreeSky } from "../../sixdegrees/DegreeSky";
import { countLinks } from "../../sixdegrees/saved";
import { PARTY_LINKS } from "../../topicDraft/chain/party";
import { addLink, startChain, undoLink, type ChainGraph, type ChainPerson, type ChainRun } from "../../topicDraft/chain/rules";
import { CHAIN_TOPICS, chainIfLoaded, loadChain, type ChainTopic } from "../../topicDraft/chain/topics";
import { ranked, type DegreesRound, type DegreesView as View } from "../../topicDraft/formats/degrees";
import { own } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";
import { degClock, degHeadline, degPhase, loadDraft, roundOrder, saveDraft, took } from "./degreesBoard";
import { canMoveOn, LeaveGame, PartyActions, PartyClock, WaitingForHost } from "./partyBits";

/** The topic's records, loaded once per page; `retry` after a failed download. */
function useChain(topic: string): { g: ChainGraph | null; failed: boolean; retry: () => void } {
  const [got, setGot] = useState<{ topic: string; g: ChainGraph | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    loadChain(topic).then((g) => { if (live) setGot({ topic, g }); }, () => { if (live) setGot({ topic, g: null }); });
    return () => { live = false; };
  }, [topic, attempt]);
  const mine = got?.topic === topic ? got : null;
  return { g: mine?.g ?? null, failed: !!mine && !mine.g, retry: () => { setGot(null); setAttempt((n) => n + 1); } };
}

/** True once the clock has run out. Re-armed when the offset is corrected; never while paused. */
function useExpired(deadline: number, offset: number, paused: boolean): boolean {
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setOver(deadline), Math.max(0, deadline - (Date.now() + offset)));
    return () => clearTimeout(t);
  }, [deadline, offset, paused]);
  return over === deadline;
}

function Loading({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed
    ? <section className="px-box dg-card"><p className="dg-msg no" role="alert">The players did not load.</p><PixelButton variant="gold" onClick={retry}>Try again</PixelButton></section>
    : <p className="party-status" role="status">Loading the players…</p>;
}

export function DegreesView({ ctl }: { ctl: GameCtl }) {
  const { play } = useSound();
  const s = ctl.state as unknown as View;
  const me = ctl.me ?? "";
  const deal = s.deals[s.round]!;
  const meta = CHAIN_TOPICS.find((t) => t.id === deal.topic)!;
  const { g, failed, retry } = useChain(deal.topic);
  const gone = [...s.gone, ...(ctl.gone ?? [])];
  const tv = !s.players.includes(me);
  const watching = tv || gone.includes(me);
  const clock = degClock(s);
  const leader = roundOrder(s.players, s)[0]?.f;
  const last = s.phase === "reveal" ? s.history.at(-1) : undefined;

  const was = useRef(s.phase);
  useEffect(() => {
    if (was.current !== s.phase) play(s.phase === "reveal" ? "reveal" : "pick");
    was.current = s.phase;
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.round]);

  return (
    <PixelShell world="degrees">
      <div className={`party-page dg-page sd-page ${tv ? "tv" : ""}`}>
        <header className="party-sign dg-sign dc-sign">
          <div>
            <p className="eyebrow">Six Degrees of {meta.of}{deal.host ? " · the host's pair" : ""}</p>
            <h1>{degPhase(s)}</h1>
          </div>
          {clock && <PartyClock deadline={clock.deadline} offset={ctl.offset} total={clock.total} />}
        </header>

        {!g ? <Loading failed={failed} retry={retry} /> : last ? <RoundResult s={s} r={last} g={g} me={me} tv={tv} /> : watching ? (
          <>
            <DegreeSky from={nameIn(g, deal.a)} to={nameIn(g, deal.b)} links={leader?.links ?? 0} best={0} state={leader ? "won" : "open"} />
            <Race s={s} me={me} gone={gone} />
          </>
        ) : <Desk key={`${s.startedAt}.${s.round}`} s={s} g={g} meta={meta} me={me} gone={gone} ctl={ctl} />}

        {last && (canMoveOn(ctl)
          ? <PixelButton variant="gold" className="dg-next" onClick={() => ctl.dispatch({ type: "next", by: me })}>{s.round + 1 >= s.total ? "Final scores >" : "Next round >"}</PixelButton>
          : <WaitingForHost ctl={ctl} />)}
        {!tv && ctl.leave && <LeaveGame onLeave={ctl.leave} />}
      </div>
    </PixelShell>
  );
}

/** Who has finished and in how many links. Never who is in their chain. */
function Race({ s, me, gone }: { s: View; me: string; gone: string[] }) {
  return (
    <section className="px-box dg-card" aria-label="The race">
      <ul className="dg-scores">
        {roundOrder(s.players, s).map(({ name, f }) => (
          <li key={name} className={name === me ? "me" : ""}>
            <span className="n">{name}{name === me ? " (you)" : ""}</span>
            <b className={f ? "" : "sd-wait"}>{f ? countLinks(f.links) : gone.includes(name) ? "Left" : s.locked.includes(name) ? "Passed" : "Linking…"}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One player's round: build a chain, send it when it joins up, then try for a shorter one or call it done. */
function Desk({ s, g, meta, me, gone, ctl }: { s: View; g: ChainGraph; meta: ChainTopic; me: string; gone: string[]; ctl: GameCtl }) {
  const { play } = useSound();
  const { a, b } = s.deals[s.round]!;
  const mine = own(s.finishes, me);
  const locked = s.locked.includes(me);
  const [run, setRun] = useState<ChainRun>(() => loadDraft(s, me, a, b) ?? startChain([a, b]));
  /** Building again after a finish. */
  const [again, setAgain] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  /** The last finished chain sent; it waits until the room's state shows it. */
  const [sent, setSent] = useState<string[] | null>(null);
  const unsent = sent && !(mine && mine.links <= sent.length - 1) ? sent : null;
  const [busy, setBusy] = useState(false);
  const expired = useExpired(s.phaseAt + s.seconds * 1000, ctl.offset, !!ctl.paused);
  const building = !locked && !expired && !unsent && (!mine || again);
  const shown = building ? run.chain : unsent ?? (mine?.chain.length ? mine.chain : run.chain);
  const joined = !building && shown.at(-1) === b;

  const keep = (r: ChainRun) => { setRun(r); if (!r.over) saveDraft(s, me, r); };
  const send = async (chain: string[]) => {
    setSent(chain);
    setBusy(true);
    let r;
    try { r = await ctl.dispatch({ type: "finish", by: me, chain }); } catch { r = { ok: false }; }
    setBusy(false);
    if (r && !r.ok) return setNote({ text: "Your chain was not sent. Try again.", bad: true });
    setAgain(false);
    keep(startChain([a, b]));
  };
  const pick = (p: ChainPerson) => {
    const last = run.chain.at(-1)!;
    // Once finished, only a shorter chain counts, so the limit drops with it.
    const max = mine ? mine.links - 1 : PARTY_LINKS;
    const { run: next, result } = addLink(g, run, p[0], max);
    play(result === "miss" ? "wrong" : result === "won" ? "win" : "pick");
    setNote(pickNote(g, meta, last, p, result, max));
    keep(next);
    if (result === "won") void send(next.chain);
  };
  const done = async () => {
    setBusy(true);
    let r;
    try { r = await ctl.dispatch({ type: "lock", by: me }); } catch { r = { ok: false }; }
    setBusy(false);
    if (r && !r.ok) setNote({ text: "That did not go through. Try again.", bad: true });
  };

  const status = unsent ? (busy ? "Sending your chain…" : expired ? "Time! That one came too late." : note?.text)
    : locked ? (mine ? "You're in. Waiting for the others." : "You passed this round. Waiting for the others.")
    : expired ? "Time!"
    : mine && !again ? `Linked in ${mine.links}. Think there is a shorter way?`
    : note?.text ?? `${PARTY_LINKS} links at most. Undo is free.`;
  return (
    <>
      <DegreeSky from={nameIn(g, a)} to={nameIn(g, b)} links={shown.length - 1} best={0} state={joined ? "won" : "open"} />
      <div className="ct-bar sd-bar">
        <p className={`ct-status dc-note ${note?.bad && (building || unsent) ? "bad" : ""}`} role="status">{status}</p>
        <div className="flex flex-wrap">
          {unsent && !busy && !expired && <PixelButton variant="gold" onClick={() => void send(unsent)}>Send again</PixelButton>}
          {building && <PixelButton variant="alt" disabled={run.chain.length < 2} onClick={() => { keep(undoLink(run)); setNote(null); focusPicker(); }}>Undo</PixelButton>}
          {mine && !again && !locked && !expired && !unsent && <PixelButton variant="alt" onClick={() => { flushSync(() => { setNote(null); setAgain(true); }); focusPicker(); }}>Try shorter</PixelButton>}
          {!locked && !expired && !unsent && <PixelButton variant={mine ? "gold" : "alt"} disabled={busy} onClick={() => void done()}>{mine ? "I'm done" : "Pass"}</PixelButton>}
        </div>
      </div>
      <ol className="dc-chain" aria-label={joined ? "Your chain" : "Chain so far"}>
        <ChainSteps g={g} ids={shown} end={b} />
        {building && <ChainPicker g={g} meta={meta} last={run.chain.at(-1)!} onPick={pick} />}
        {!joined && <ChainTarget g={g} id={b} />}
      </ol>
      <Race s={s} me={me} gone={gone} />
    </>
  );
}

/** The round's table, the winning chain, and a shortest one when nobody found it. */
function RoundResult({ s, r, g, me, tv }: { s: View; r: DegreesRound; g: ChainGraph; me: string; tv: boolean }) {
  const order = roundOrder(s.players, r);
  const top = order[0]?.f ? order[0] : null;
  const best = r.best.length - 1;
  const mine = own(r.finishes, me);
  const title = top ? `${top.name} links them in ${top.f!.links}` : "Nobody linked them";
  // Nobody scrolls a TV: one chain, sideways, and no table (the leaderboard beside it has the points).
  if (tv) return (
    <>
      <DegreeSky from={nameIn(g, r.a)} to={nameIn(g, r.b)} links={top?.f!.links ?? 0} best={best} state={top ? "won" : "lost"} />
      <section className="px-box dg-card" aria-label="Round result">
        <h2 className="dg-title" role="status">{title}</h2>
        {(!top || top.f!.links > best) && <p className="dg-msg">{top ? `It can be done in ${best}. See how on your phone.` : `It can be done in ${best}:`}</p>}
        <ol className="dc-chain wide"><ChainSteps g={g} ids={top ? top.f!.chain : r.best} end={r.b} /></ol>
      </section>
    </>
  );
  return (
    <>
      <DegreeSky from={nameIn(g, r.a)} to={nameIn(g, r.b)} links={top?.f!.links ?? 0} best={best} state={top ? "won" : "lost"} />
      <section className="px-box dg-card" aria-label="Round result">
        <h2 className="dg-title" role="status">{title}</h2>
        <ol className="dg-scores">
          {order.map(({ name, f }) => (
            <li key={name} className={name === me ? "me" : ""}>
              <span className="n">{name}{name === me ? " (you)" : ""}</span>
              <span className="sd-took">{f ? `${countLinks(f.links)} · ${took(f.at)}` : "No chain"}</span>
              <b>+{own(r.gained, name) ?? 0}</b>
            </li>
          ))}
        </ol>
      </section>
      {top && <Shown g={g} title={top.name === me ? "Your chain" : `${top.name}'s chain`} ids={top.f!.chain} />}
      {mine && top?.name !== me && <Shown g={g} title="Your chain" ids={mine.chain} />}
      {(!top || top.f!.links > best) && <Shown g={g} title={`A shortest chain: ${countLinks(best)}`} ids={r.best} />}
      <Totals s={s} me={me} />
    </>
  );
}

const Shown = ({ g, title, ids }: { g: ChainGraph; title: string; ids: string[] }) => (
  <section><h2 className="dc-best">{title}</h2><ol className="dc-chain"><ChainSteps g={g} ids={ids} end={ids.at(-1)!} /></ol></section>
);

function Totals({ s, me }: { s: View; me: string | null }) {
  return (
    <section className="px-box dg-card" aria-label="Scores">
      <p className="dg-eyebrow">Scores</p>
      <ol className="dg-scores">
        {ranked(s).map((r) => <li key={r.name} className={r.name === me ? "me" : ""}><span className="pl">#{r.place}</span><span className="n">{r.name}{r.name === me ? " (you)" : ""}</span><b>{r.points}</b></li>)}
      </ol>
    </section>
  );
}

export function DegreesResults({ ctl, onAgain, onRematch }: { ctl: GameCtl; onAgain?: () => void; onRematch?: () => void }) {
  const s = ctl.state as unknown as View;
  const first = ranked(s).filter((r) => r.place === 1);
  const { g } = useChain(s.deals[0]?.topic ?? "nba");
  const rounds = s.history.map((r) => ({ r, top: roundOrder(s.players, r)[0] }));
  return (
    <PixelShell world="degrees">
      <div className="party-page dg-page sd-page">
        <section className={`px-box dg-card dg-winner ${first.length === 1 ? "px-confetti" : ""}`}>
          <p className="dg-eyebrow">Six Degrees · final scores</p>
          <h2 role="status">{degHeadline(s)}</h2>
          <p className="dg-msg">{first.map((r) => r.name).join(" and ")} on {first[0]?.points ?? 0}</p>
        </section>
        <Totals s={s} me={ctl.me} />
        {g && rounds.length > 0 && (
          <section className="px-box dg-card" aria-label="The rounds">
            <p className="dg-eyebrow">The rounds</p>
            <ol className="sd-rounds">
              {rounds.map(({ r, top }, i) => { const rg = chainIfLoaded(s.deals[i]?.topic ?? "") ?? g; return <li key={i}><b>{nameIn(rg, r.a)} to {nameIn(rg, r.b)}</b><span>{top?.f ? `${top.name}, ${countLinks(top.f.links)}` : "Nobody"} · best {r.best.length - 1}</span></li>; })}
            </ol>
          </section>
        )}
        <PartyActions onAgain={onAgain} onRematch={onRematch} />
      </div>
    </PixelShell>
  );
}
