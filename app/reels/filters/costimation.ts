// Costimation as a reel filter: the product (photo, name, where it's sold) over the player's head; the guess being typed,
// the hints and then the real price under their face. The wheel, the typing and the buttons stay in the game, under the video.
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";

export type CostResult = { close: number; rank: string; price: string; yours: string; truth: number; guess: number };
export type CostView = {
  round: number;
  total: number;
  /** `pic` is null when there is no drawable photo, or while the foggy-photo power-up hides it. */
  product: { name: string; pic: string | null; sub: string; currency: string } | null;
  spinning: boolean;
  guess: string;
  hints: string[];
  nudge?: string;
  /** Seconds left, with the timer power-up. */
  left?: number;
  result?: CostResult;
  /** The player's altitude, 0 to 1. */
  altitude: number;
  /** At the end: everyone's altitude, highest first. */
  ranking?: [string, number][];
  done: boolean;
};

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790;
const pct = (x: number) => `${Math.round(x * 100)}%`;

function top(v: CostView): Shape[] {
  const out: Shape[] = [
    { kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 },
    { kind: "text", x: LEFT + 24, y: 118, text: `Costimation · round ${v.round}/${v.total}`, size: 22, color: PX.lav, maxW: W - 160 },
    { kind: "text", x: LEFT + W - 24, y: 118, text: pct(v.altitude), size: 22, color: PX.gold, align: "right" },
  ];
  const p = v.product;
  if (!p) {
    out.push({ kind: "text", x: REEL_W / 2, y: 260, text: v.spinning ? "Spinning…" : "Spin the wheel", size: 40, color: PX.gold, align: "center" });
    return out;
  }
  out.push({ kind: "box", x: LEFT + 20, y: 148, w: 236, h: 236, fill: "#ffffff" });
  out.push({ kind: "picture", x: LEFT + 28, y: 156, w: 220, h: 220, src: p.pic, label: "?" });
  const tx = LEFT + 280, tw = W - 300;
  wrapText(p.name, 20).slice(0, 3).forEach((l, i) => out.push({ kind: "text", x: tx, y: 180 + i * 40, text: l, size: 28, color: PX.fg, maxW: tw, font: "body" }));
  out.push({ kind: "text", x: tx, y: 320, text: p.sub, size: 20, color: PX.lav, maxW: tw, font: "body" });
  out.push({ kind: "text", x: tx, y: 362, text: `Price in ${p.currency}`, size: 20, color: PX.gold, maxW: tw });
  return out;
}

function bottom(v: CostView): Shape[] {
  const out: Shape[] = [];
  const panel = (h: number) => out.push({ kind: "box", x: LEFT, y: LOW, w: W, h, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
  if (v.done && v.ranking) {
    const rows = v.ranking.slice(0, 4);
    panel(110 + rows.length * 56);
    out.push({ kind: "text", x: REEL_W / 2, y: LOW + 50, text: `${pct(v.altitude)} altitude`, size: 40, color: PX.gold, align: "center" });
    rows.forEach(([name, a], i) => out.push({ kind: "text", x: REEL_W / 2, y: LOW + 120 + i * 56, text: `${i + 1}. ${name} ${pct(a)}`, size: 26, color: name === "YOU" ? PX.mint : PX.fg, align: "center" }));
    return out;
  }
  const r = v.result;
  if (r && v.product) {
    panel(330);
    out.push({ kind: "text", x: REEL_W / 2, y: LOW + 40, text: `${r.rank} · ${pct(r.close)} close`, size: 26, color: r.close >= 0.6 ? PX.mint : PX.rose, align: "center" });
    out.push({ kind: "text", x: REEL_W / 2, y: LOW + 100, text: `It costs ${r.price}`, size: 40, color: PX.gold, align: "center" });
    // The scale: where the real price and the guess sit, from nothing to twice the price.
    const max = Math.max(r.truth * 2, r.guess * 1.05) || 1, sx = LEFT + 40, sw = W - 80, sy = LOW + 170;
    const at = (x: number) => sx + Math.min(1, x / max) * sw;
    out.push({ kind: "box", x: sx, y: sy, w: sw, h: 16, fill: PX.panel });
    out.push({ kind: "box", x: at(r.truth) - 6, y: sy - 18, w: 12, h: 52, fill: PX.mint });
    out.push({ kind: "box", x: at(r.guess) - 6, y: sy - 18, w: 12, h: 52, fill: PX.gold });
    out.push({ kind: "text", x: REEL_W / 2, y: LOW + 250, text: `You said ${r.yours}`, size: 28, color: PX.fg, align: "center" });
    return out;
  }
  if (!v.product) return out;
  panel(330);
  out.push({ kind: "text", x: LEFT + 24, y: LOW + 34, text: "Your guess", size: 20, color: PX.lav });
  if (v.left != null) out.push({ kind: "text", x: LEFT + W - 24, y: LOW + 34, text: `${v.left}s`, size: 22, color: v.left <= 5 ? PX.rose : PX.gold, align: "right" });
  out.push({ kind: "text", x: REEL_W / 2, y: LOW + 100, text: `${v.product.currency} ${v.guess || "…"}`, size: 56, color: PX.gold, align: "center" });
  [...v.hints.slice(0, 2), ...(v.nudge ? [v.nudge] : [])].forEach((h, i) =>
    out.push({ kind: "text", x: REEL_W / 2, y: LOW + 180 + i * 44, text: h, size: 22, color: h === v.nudge ? PX.rose : PX.fg, align: "center", maxW: W - 48, font: "body" }));
  return out;
}

export const costimationLayout = (v: CostView): Shape[] => [...top(v), ...bottom(v)];
