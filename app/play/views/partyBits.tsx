"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Sprite } from "../../components/pixel/Sprite";
import { hero, type Sprite as SpriteData } from "../../components/pixel/sprites";
import { PixelButton } from "../../components/pixel/PixelUI";
import { DRINK_CARD_MS, type DrinkCall, type DrinkState } from "../../topicDraft/party/drinks";
import { has } from "../../topicDraft/party/own";
import type { GameCtl } from "../useGame";

/** The pixel character for the player in seat `i`. The one place to swap in player-chosen characters later. */
export const playerSprite = (i: number): SpriteData => hero(i);

const MUG: SpriteData = {
  rows: ["..FFFFFF....", "..FFFFFF....", ".XWWWWWWX...", ".XAAAAAAXXX.", ".XAAAAAAX.X.", ".XAAAAAAX.X.", ".XAAAAAAXXX.", ".XAAAAAAX...", "..XXXXXX...."],
  pal: { X: "#2b1a0e", W: "#fff4d6", A: "#e0a030", F: "#fff4d6" },
};
const DROP: SpriteData = {
  rows: ["...X....", "..XXX...", "..XXX...", ".XXXXX..", "XXXXXXX.", "XXXXXXX.", ".XXXXX..", "..XXX..."],
  pal: { X: "#7dd3fc" },
};

export const WATER_LINE = "Water counts and nobody has to drink.";

/** The small line every drinking screen carries. */
export const WaterLine = () => <p className="tavern-water"><Sprite sprite={DROP} size={14} /> {WATER_LINE}</p>;

/** Host switch for sip cards. Turning it on needs the host to confirm everyone is of legal drinking age. */
export function DrinkingToggle({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) {
  const [asking, setAsking] = useState(false);
  const switchRef = useRef<HTMLButtonElement>(null);
  const close = () => {
    setAsking(false);
    switchRef.current?.focus();
  };
  useEffect(() => {
    if (!asking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking]);
  return (
    <div className="tavern-toggle">
      <button ref={switchRef} type="button" role="switch" aria-checked={value} onClick={() => (value ? onChange(false) : setAsking(true))} className={`tavern-switch ${value ? "on" : ""}`}>
        <Sprite sprite={MUG} size={28} />
        <span className="txt"><b>Drinking mode</b><span>{value ? "On. Cards will hand out sips." : "Off. Sip cards stay hidden."}</span></span>
        <span className="pip" aria-hidden>{value ? "ON" : "OFF"}</span>
      </button>
      <WaterLine />
      {asking && (
        <div className="tavern-modal" role="dialog" aria-modal="true" aria-label="Drinking mode">
          <div className="tavern-sheet">
            <Sprite sprite={MUG} size={40} />
            <p>Everyone playing is of legal drinking age.</p>
            <WaterLine />
            <div className="row">
              <button type="button" className="tavern-btn go" onClick={() => { close(); onChange(true); }}>Yes, turn it on</button>
              <button type="button" className="tavern-btn" autoFocus onClick={close}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const BOOTH: SpriteData = {
  rows: ["XXXXXXXXXX", "XRWRWRWRWX", "XXXXXXXXXX", ".XBNBNBNX.", ".XBNBNBNX.", ".XBNBNBNX.", ".XBNBNBNX.", ".XBNBNBNX.", ".X..KK..X.", ".X..KK..X."],
  pal: { X: "#2a180c", R: "#c8392b", W: "#f3ead0", B: "#27406e", N: "#3c5a92", K: "#14101f" },
};

/** Host switch for the vote reveal: open the booths, or keep every vote secret for the whole game. */
export function ShowVotesToggle({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} className={`tavern-switch hall ${value ? "on" : ""}`}>
      <Sprite sprite={BOOTH} size={28} />
      <span className="txt"><b>Show votes</b><span>{value ? "On. The booths open after each card." : "Off. Votes stay secret, and only totals show at the end."}</span></span>
      <span className="pip" aria-hidden>{value ? "ON" : "OFF"}</span>
    </button>
  );
}

/** Remembers for this tab which sip cards have been shown, per room and game, so a refresh or a later screen does not call them again. */
const drinkSeenKey = (game: number, seq: number) => `toppic:drink-seen:${window.location.pathname}:${game}:${seq}`;
const drinkSeen = (game: number, seq: number) => {
  try {
    return window.sessionStorage.getItem(drinkSeenKey(game, seq)) !== null;
  } catch {
    return false;
  }
};
const markDrinkSeen = (game: number, seq: number) => {
  try {
    window.sessionStorage.setItem(drinkSeenKey(game, seq), "1");
  } catch {
    /* storage unavailable: the card may show again, which is harmless */
  }
};

/**
 * Sip cards for this round, as a tavern slate. Shows for 4 seconds, tap to dismiss, and shows once per `seq`: a card
 * this tab showed to the end stays closed, and one the game cut short gets its turn on the next screen. `game` is a
 * public key for this game. `names` maps a card's player to a seat so the sprite matches the rest of the game.
 */
export function DrinkCard({ calls, seq, game, names = [] }: { calls: DrinkCall[]; seq: number; game: number; names?: string[] }) {
  const [shown, setShown] = useState(() => (drinkSeen(game, seq) ? -1 : seq));
  const hasCalls = calls.length > 0;
  useEffect(() => {
    if (!hasCalls) return;
    if (drinkSeen(game, seq)) return setShown(-1);
    setShown(seq);
    const id = setTimeout(() => {
      markDrinkSeen(game, seq);
      setShown(-1);
    }, DRINK_CARD_MS);
    return () => clearTimeout(id);
  }, [seq, game, hasCalls]);
  if (shown !== seq || !hasCalls) return null;
  const close = (e: MouseEvent) => {
    e.stopPropagation();
    markDrinkSeen(game, seq);
    setShown(-1);
  };
  return (
    <div className="tavern-card" onClick={close}>
      <div className="said" role="status" aria-live="polite">
        <ul>
          {calls.map((c, i) => (
            <li key={`${seq}-${i}`} className={c.water ? "water" : ""}>
              <Sprite sprite={c.water ? DROP : c.to === "all" ? MUG : playerSprite(Math.max(0, names.indexOf(c.to)))} size={24} />
              <span className="who"><b>{c.to === "all" ? "Everyone" : c.to}</b><span>{c.reason}</span></span>
              <span className="sips">{c.water ? "Water" : c.handsOut ? `Hand out ${c.sips}` : `${c.sips} ${c.sips === 1 ? "sip" : "sips"}`}</span>
            </li>
          ))}
        </ul>
        <WaterLine />
      </div>
      <button type="button" className="hint" onClick={close}>Close</button>
    </div>
  );
}

/** What a drinking game carries at the foot of its screen: the water line, and the sip card while `card` is on. */
export function PartyDrinks({ s, card = true, game = s.startedAt ?? 0 }: { s: { drinks?: DrinkState; players: string[]; startedAt?: number }; card?: boolean; game?: number }) {
  if (!s.drinks) return null;
  return <><WaterLine />{card && <DrinkCard calls={s.drinks.calls} seq={s.drinks.seq} game={game} names={s.players} />}</>;
}

const CLOCK_TICKS = 10;

/** A countdown for timed party phases, read against the server clock: a pixel read-out over a draining row of ticks. */
export function PartyClock({ deadline, offset, total }: { deadline: number; offset: number; total: number }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(id);
  }, [offset]);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const lit = Math.ceil(Math.max(0, Math.min(1, (deadline - now) / total)) * CLOCK_TICKS);
  return (
    <span className={`px-clock ${left <= 5 ? "low" : ""}`} role="timer" aria-label={`${left} seconds left`}>
      <b>{left}</b>
      <span className="ticks" aria-hidden>{Array.from({ length: CLOCK_TICKS }, (_, i) => <i key={i} className={i < lit ? "on" : ""} />)}</span>
    </span>
  );
}

/**
 * A row of pixel voting booths. Every player is a little pixel person waiting outside; once they vote they walk
 * into a booth and its curtain closes. On the reveal the curtains open and each person holds up their side.
 */
export function VoteBooths({ players, voted, reveal, labels, gone = [] }: { players: string[]; voted: Set<string>; reveal?: Record<string, "a" | "b">; labels?: { a: string; b: string }; gone?: string[] }) {
  const here = players.filter((p) => !gone.includes(p));
  return (
    <ul className="party-booths" aria-label={reveal ? "How everyone voted" : `${here.filter((p) => voted.has(p)).length} of ${here.length} voted`}>
      {players.map((p, i) => {
        const inside = voted.has(p) || !!reveal;
        const side = reveal && has(reveal, p) ? reveal[p] : undefined;
        const left = gone.includes(p);
        return (
          <li key={p} className={`booth ${inside ? "in" : ""} ${reveal ? "open" : ""} ${left ? "is-gone" : ""}`}>
            <span className="cabin" aria-hidden>
              <span className="roof" />
              <span className="walker"><Sprite sprite={playerSprite(i)} size={24} /></span>
              <span className="curtain" />
              {side && <span className={`sign ${side}`}>{side === "a" ? "A" : "B"}</span>}
            </span>
            <span className="name">{p}</span>
            <span className="sr-only">{side && labels ? labels[side] : inside ? "voted" : left ? "left" : "thinking"}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Only the host ends a reveal early (the server checks it too). A game on one device has no host to wait for. */
export const canMoveOn = (ctl: GameCtl) => !ctl.online || (!!(ctl.seat ?? ctl.me) && ctl.host === (ctl.seat ?? ctl.me)); // an out host still moves on

/** Instead of the Next button, for everyone but the host. */
export const WaitingForHost = ({ ctl }: { ctl: GameCtl }) => <p className="party-status">{ctl.host ?? "The host"} moves on when ready.</p>;

/** Walking out of a running game takes two taps, and the first one's spot becomes Stay, so a double tap keeps you in. */
export function LeaveGame({ onLeave }: { onLeave: () => void }) {
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!asking) return <div className="party-leave"><button type="button" className="ask" onClick={() => setAsking(true)}>Leave game</button></div>;
  return (
    <div className="party-leave" role="group" aria-label="Leave game">
      <p>Leave this game? It carries on without you.</p>
      <div className="party-actions">
        <PixelButton variant="alt" onClick={() => setAsking(false)}>Stay</PixelButton>
        <PixelButton disabled={leaving} onClick={() => { setLeaving(true); onLeave(); }}>Leave</PixelButton>
      </div>
    </div>
  );
}

/**
 * A party game's results buttons, for the host only (a guest gets neither). "Pick another game" takes the room back to
 * the lobby and is always there for the host, also mid-tournament when the next planned game is a different one and a
 * rematch is not offered.
 */
export function PartyActions({ onAgain, onRematch, again = "Play again", className = "party-actions" }: { onAgain?: () => void; onRematch?: () => void; again?: string; className?: string }) {
  if (!onAgain && !onRematch) return null;
  return (
    <div className={className}>
      {onRematch && <PixelButton variant="gold" onClick={onRematch}>{again}</PixelButton>}
      {onAgain && <PixelButton variant={onRematch ? "alt" : "gold"} onClick={onAgain}>Pick another game</PixelButton>}
    </div>
  );
}

/** Everyone's final score, best first; ties share a place. `kind` is the game's class prefix. */
export function FinalScores({ kind, rows, me, gone }: { kind: "pk" | "sl"; rows: { p: string; seat: number; score: number }[]; me: string | null; gone?: string[] }) {
  const place = (i: number) => rows.findIndex((r) => r.score === rows[i]!.score) + 1;
  return (
    <ol className={`${kind}-final`}>
      {rows.map((r, i) => (
        <li key={r.p} className={`${place(i) === 1 && r.score > 0 ? "top" : ""} ${r.p === me ? "me" : ""} ${gone?.includes(r.p) ? "is-gone" : ""}`}>
          <span className="rk">{place(i)}</span>
          <Sprite sprite={playerSprite(r.seat)} size={20} />
          <span className="name">{r.p}</span>
          <b>{r.score.toLocaleString("en-US")}</b>
        </li>
      ))}
    </ol>
  );
}
