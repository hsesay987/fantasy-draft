"use client";

// The masked ball both Imposter modes play in: the scene, the masks and the sealed card.
import { Sprite } from "../../components/pixel/Sprite";
import type { Sprite as SpriteData } from "../../components/pixel/sprites";
import { playerSprite } from "./partyBits";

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

