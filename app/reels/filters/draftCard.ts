// The draft team card as a reel filter: a short clip filmed on the results, not the draft itself (drafts run long).
// The mission sits over the player's head; their picks drop in one at a time under their face, then the score, the
// place and a line from the verdict land over their head.
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";
import type { ReelItem } from "./blind";

export type DraftCardResult = { score: number; place: number; of: number; winner: string; line?: string };
/** `shown`: how many picks are revealed so far; `result` appears once they all are. */
export type DraftCardView = { title: string; me: string; picks: ReelItem[]; shown: number; result: DraftCardResult | null };

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790, BOTTOM = 1180;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** When each step happens, in ms after filming starts: the first pick, one more every `step`, then the score, then the end. */
export function draftCardTimes(n: number) {
  const first = 1_500, step = 1_000, scoreAt = first + Math.max(0, n - 1) * step + 1_400, doneAt = scoreAt + 3_500;
  return { first, step, scoreAt, doneAt, shownAt: (ms: number) => (ms < first ? 0 : Math.min(n, 1 + Math.floor((ms - first) / step))) };
}

export function draftCardLayout({ title, me, picks, shown, result }: DraftCardView): Shape[] {
  const out: Shape[] = [{ kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 }];
  const t = (text: string, x: number, y: number, size: number, color: string, font?: "body", maxW = W - 48) =>
    out.push({ kind: "text", x, y, text, size, color, align: "center", maxW, ...(font ? { font } : {}) });

  t(title, REEL_W / 2, 118, 24, PX.lav);
  if (!result) {
    t(me === "You" ? "Your team" : `${me}'s team`, REEL_W / 2, 230, 60, PX.gold);
    t(`${Math.min(shown, picks.length)} / ${picks.length}`, REEL_W / 2, 320, 30, PX.fg);
  } else {
    t(String(Math.round(result.score)), REEL_W / 2, 215, 96, PX.gold);
    const won = result.winner === me;
    t(`${won ? (me === "You" ? "You win!" : `${me} wins!`) : `${result.winner} wins`} · ${ordinal(result.place)} of ${result.of}`, REEL_W / 2, 300, 30, won ? PX.mint : PX.rose);
    wrapText(result.line ?? "", 40).slice(0, 2).forEach((l, i) => t(l, REEL_W / 2, 352 + i * 34, 22, PX.fg, "body"));
  }

  // Picks: two columns of picture + name, as many rows as the team needs, within the lower band.
  const cols = 2, gap = 10, rows = Math.max(1, Math.ceil(picks.length / cols));
  const cw = (W - gap) / cols, ch = Math.min(124, (BOTTOM - LOW - gap * (rows - 1)) / rows), pic = ch - 16;
  picks.slice(0, shown).forEach((p, i) => {
    const x = LEFT + (i % cols) * (cw + gap), y = LOW + Math.floor(i / cols) * (ch + gap);
    out.push({ kind: "box", x, y, w: cw, h: ch, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    out.push({ kind: "picture", x: x + 8, y: y + 8, w: pic, h: pic, src: p.src, label: p.name });
    out.push({ kind: "text", x: x + 8 + pic + (cw - pic - 16) / 2, y: y + ch / 2, text: p.name, size: 22, color: PX.fg, align: "center", maxW: cw - pic - 28, font: "body" });
  });
  return out;
}
