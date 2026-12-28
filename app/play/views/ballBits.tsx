"use client";

// The masked ball both Imposter modes play in: the scene, the masks, the sealed card, the vote and the unmasking.
import { PixelBox } from "../../components/pixel/PixelUI";
import { Sprite } from "../../components/pixel/Sprite";
import type { Sprite as SpriteData } from "../../components/pixel/sprites";
import { WorldScene } from "../../components/pixel/WorldScene";
import type { ImposterState } from "../../topicDraft/formats/imposter";
import { has, own } from "../../topicDraft/party/own";
import { teamsFor } from "../teamStandings";
import type { GameSetup } from "../types";
import type { GameCtl } from "../useGame";
import { DrinkCard, playerSprite, WaterLine } from "./partyBits";
import { TeamBoard } from "./TeamBoard";

export const SCENE = "A moonlit ballroom with a candle chandelier and masked couples waltzing";

const MASK_COLORS = ["#ffd23f", "#f4f6ff", "#ff4d6d", "#f4f6ff", "#c084fc", "#ffd23f"];
/** A half-mask cut to sit on a player sprite, the same size so the two line up. */
const faceMask = (seat: number): SpriteData => ({
  rows: ["......F.", ".....F..", ".MMMMMM.", "MM0MM0MM", "..M..M..", "........", "........", "........", "........", "........"],
  pal: { M: MASK_COLORS[seat % MASK_COLORS.length]!, 0: "#0d0414", F: "#e8c26a" },
});
export const VENETIAN: SpriteData = {
  rows: ["GG............GG", "GWGG........GGWG", "GWWWGGGGGGGGWWWG", "GWWWWWWWWWWWWWWG", "GWW00WWWWWW00WWG", ".GW000WWWW000WG.", ".GWWWWWGGWWWWWG.", "..GGWSG..GSWGG..", "....GG....GG...."],
  pal: { G: "#e8c26a", W: "#b3203f", S: "#7a1230", 0: "#0d0414" },
};
export const ENVELOPE: SpriteData = {
  rows: ["XXXXXXXXXXXXXXXX", "XWWWWWWWWWWWWWWX", "XXWWWWWWWWWWWWXX", "XDXWWWWWWWWWWXDX", "XDDXWWWWWWWWXDDX", "XDDDXWWRRWWXDDDX", "XDDDDXRRRRXDDDDX", "XDDDXDRRRRDXDDDX", "XDDXDDDRRDDDXDDX", "XDXDDDDDDDDDDXDX", "XXDDDDDDDDDDDDXX", "XXXXXXXXXXXXXXXX"],
  pal: { X: "#2b1420", W: "#fff7e6", D: "#e4d6b4", R: "#b3203f" },
};

/** A player at the ball: their usual sprite wearing a mask. */
export function MaskedPlayer({ seat, size = 24 }: { seat: number; size?: number }) {
  return (
    <span className="masked">
      <Sprite sprite={playerSprite(seat)} size={size} />
      <Sprite sprite={faceMask(seat)} size={size} className="mask" />
    </span>
  );
}

const seatOf = (s: ImposterState, p: string) => Math.max(0, s.players.indexOf(p));

/** The vote: tap a player on a phone, or how many have voted for anyone watching. */
export function VotePanel({ s, ctl }: { s: ImposterState; ctl: GameCtl }) {
  const me = ctl.me ?? "";
  const gone = ctl.gone ?? [];
  const here = s.players.filter((p) => !gone.includes(p));
  const myVote = own(s.votes, me);
  const count = `${here.filter((p) => has(s.votes, p)).length} of ${here.length} voted`;
  if (!s.players.includes(me)) return <p className="ball-wait">Voting on the phones: {count}</p>;
  return (
    <PixelBox as="section" pad={false} className="ball-panel">
      <div className="top">
        <h2>{myVote ? "Vote locked in" : "Vote for the imposter"}</h2>
        <p className="hint">{count}</p>
      </div>
      <div className="ball-grid">
        {s.players.filter((p) => p !== me).map((p) => (
          <button key={p} type="button" disabled={!!myVote} aria-pressed={myVote === p} onClick={() => ctl.dispatch({ type: "accuse", by: me, target: p })} className={`ball-opt ${myVote === p ? "on" : ""} ${gone.includes(p) ? "is-gone" : ""}`}>
            <MaskedPlayer seat={seatOf(s, p)} />
            <span className="name">{p}</span>
            {gone.includes(p) && <span className="sr-only">left</span>}
          </button>
        ))}
      </div>
    </PixelBox>
  );
}

/** The top of the final screen: who won, how, and the imposter with the mask off. */
export function Unmasked({ s, eyebrow, how }: { s: ImposterState; eyebrow: string; how: string }) {
  return (
    <>
      <WorldScene world="ball" actors={[]} labels={false} track={false} caption={SCENE} />
      <div className="party-sign ball-sign px-confetti" style={{ display: "block", textAlign: "center" }}>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{s.winner === "imposter" ? "The imposter wins" : "The crew wins"}</h1>
        <p className="m-0 mt-1">{how}</p>
      </div>
      <PixelBox as="section" pad={false} className="ball-reveal">
        <span className="ball-unmask">
          <Sprite sprite={playerSprite(seatOf(s, s.imposter))} size={56} />
          <span className="fallen"><Sprite sprite={VENETIAN} size={36} /></span>
        </span>
        <div className="txt">
          <p className="lab">Under the mask</p>
          <p className="big">{s.imposter}</p>
        </div>
      </PixelBox>
    </>
  );
}

/** Who voted for whom, and the team points in a team game. */
export function VoteResults({ s, setup, me }: { s: ImposterState; setup: GameSetup; me: GameCtl["me"] }) {
  const teams = teamsFor(setup, s.players);
  const votes = Object.entries(s.votes);
  return (
    <>
      <PixelBox as="section" pad={false} className="ball-panel">
        <div className="top"><h2>Votes</h2></div>
        <ul className="ball-votes">
          {votes.map(([by, t]) => (
            <li key={by}>
              <MaskedPlayer seat={seatOf(s, by)} />
              <span className="name">{by}</span>
              <span className={`t ${t === s.imposter ? "hit" : ""}`}>{t}</span>
            </li>
          ))}
          {!votes.length && <li><span className="name" style={{ gridColumn: "1 / -1", maxWidth: "none" }}>It ended before the vote.</span></li>}
        </ul>
      </PixelBox>
      {teams && <PixelBox as="section" pad={false} className="ball-panel"><div className="top"><h2>Teams</h2></div><TeamBoard points={s.points} teams={teams} me={me} /></PixelBox>}
    </>
  );
}

export function BallDrinks({ s }: { s: ImposterState }) {
  return s.drinks ? <><WaterLine /><DrinkCard calls={s.drinks.calls} seq={s.drinks.seq} game={s.startedAt} names={s.players} /></> : null;
}
