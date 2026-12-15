// Pinpoint as a reel filter: the guess count and the two guesses before the newest over the player's head, the newest
// guess's facts under their face, and the answer with its picture once the game is over. Guesses are typed under the video.
import type { Column } from "../../pinpoint/data";
import { MAX_GUESSES, type Hint } from "../../pinpoint/engine";
import { REEL_W } from "../frame";
import { PX, type Shape } from "../shapes";
import type { ReelItem } from "./blind";

export type PinpointView = {
  topic: string;
  columns: Column[];
  /** In the order they were made. */
  hints: Hint[];
  over: boolean;
  /** Only drawn once the game is over. */
  answer: ReelItem;
};

const LEFT = 24, W = REEL_W - LEFT * 2;
const HEAT = { hit: PX.mint, warm: PX.gold, cold: PX.ink + "cc", none: PX.ink + "88" } as const;

export function pinpointLayout(v: PinpointView): Shape[] {
  const out: Shape[] = [];
  const won = v.hints.some((h) => h.correct);
  const top = v.over ? 400 : 260;

  out.push({ kind: "box", x: LEFT, y: 80, w: W, h: top - 100, fill: PX.ink + "cc", stroke: PX.gold, line: 6 });
  out.push({ kind: "text", x: LEFT + 24, y: 118, text: `Pinpoint · ${v.topic}`, size: 22, color: PX.lav, maxW: W - 48 });
  if (v.over) {
    out.push({ kind: "picture", x: LEFT + 24, y: 150, w: 210, h: 210, src: v.answer.src, label: v.answer.name });
    out.push({ kind: "text", x: LEFT + 260, y: 200, text: won ? `Got it in ${v.hints.length}!` : "It was", size: 28, color: won ? PX.mint : PX.rose, maxW: W - 290 });
    out.push({ kind: "text", x: LEFT + 260, y: 270, text: v.answer.name, size: 34, color: PX.fg, maxW: W - 290, font: "body" });
  } else {
    out.push({ kind: "text", x: REEL_W / 2, y: 195, text: `Guess ${v.hints.length + 1} of ${MAX_GUESSES}`, size: 40, color: PX.fg, align: "center" });
  }

  // The newest guess's facts sit under the face; the two guesses before it fit between the header and the face.
  const [latest, ...older] = [...v.hints].reverse();
  if (latest) {
    const cells = latest.cells;
    const perRow = 3, cw = (W - (perRow - 1) * 10) / perRow, ch = 80;
    const rows = Math.ceil(cells.length / perRow);
    const y = 790;
    out.push({ kind: "box", x: LEFT, y, w: W, h: 64 + rows * (ch + 10), fill: PX.ink + "cc", stroke: latest.correct ? PX.mint : PX.lav, line: 3 });
    out.push({ kind: "text", x: LEFT + 20, y: y + 32, text: latest.item.name, size: 28, color: PX.fg, maxW: W - 180, font: "body" });
    out.push({ kind: "text", x: LEFT + W - 20, y: y + 32, text: `${latest.closeness}%`, size: 28, color: PX.gold, align: "right" });
    cells.forEach((c, i) => {
      const col = v.columns.find((k) => k.key === c.key);
      const x = LEFT + (i % perRow) * (cw + 10), cy = y + 64 + Math.floor(i / perRow) * (ch + 10);
      const hot = c.heat === "hit" || c.heat === "warm";
      out.push({ kind: "box", x: x + 8, y: cy, w: cw - 16, h: ch, fill: HEAT[c.heat] });
      out.push({ kind: "text", x: x + cw / 2, y: cy + 22, text: col?.label ?? c.key, size: 16, color: hot ? PX.ink : PX.dim, align: "center", maxW: cw - 32 });
      out.push({ kind: "text", x: x + cw / 2, y: cy + 54, text: c.dir ? `${c.text} ${c.dir === "up" ? "↑" : "↓"}` : c.text, size: 22, color: hot ? PX.ink : PX.fg, align: "center", maxW: cw - 32, font: "body" });
    });
  }
  if (!v.over) older.slice(0, 2).forEach((h, i) => {
    const y = top + 10 + i * 82;
    out.push({ kind: "box", x: LEFT, y, w: W, h: 70, fill: PX.ink + "aa" });
    out.push({ kind: "box", x: LEFT, y: y + 62, w: (W * h.closeness) / 100, h: 8, fill: h.correct ? PX.mint : PX.gold });
    out.push({ kind: "text", x: LEFT + 20, y: y + 32, text: h.item.name, size: 24, color: PX.fg, maxW: W - 160, font: "body" });
    out.push({ kind: "text", x: LEFT + W - 20, y: y + 32, text: `${h.closeness}%`, size: 24, color: PX.gold, align: "right" });
  });
  return out;
}
