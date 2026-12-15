// NPAT's daily dig as a reel filter: the letter, the category and the clock over the player's head; the answer being
// typed, then the gem it turned into, under their face. Typing happens under the video, which the recording leaves out.
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";

export type NpatVerdict = { gem: string | null; tier?: string; points: number; text: string; note?: string };
export type NpatReelView = {
  phase: "intro" | "reel" | "ask" | "judge" | "verdict" | "end";
  letter: string;
  cat: number;
  cats: number;
  /** The category's title. */
  category: string;
  typed: string;
  /** Seconds left to answer. */
  left: number;
  /** Metres dug so far. */
  depth: number;
  points: number;
  verdict?: NpatVerdict;
  /** At the end: the zone reached, the most points there were, and one row per category (title, answer, result). */
  end?: { zone: string; max: number; rows: [string, string, string][] };
};

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790;
const n = (x: number) => x.toLocaleString("en-US");

export function npatLayout(v: NpatReelView): Shape[] {
  const out: Shape[] = [{ kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 }];
  const t = (text: string, x: number, y: number, size: number, color: string, align: "left" | "center" | "right" = "center", font?: "body") =>
    out.push({ kind: "text", x, y, text, size, color, align, maxW: W - 48, ...(font ? { font } : {}) });
  const panel = (h: number) => out.push({ kind: "box", x: LEFT, y: LOW, w: W, h, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
  const label = v.phase === "intro" || v.phase === "reel" ? "Name Place Animal Thing" : `Letter ${v.letter} · ${Math.min(v.cat + 1, v.cats)}/${v.cats}`;
  out.push({ kind: "text", x: LEFT + 24, y: 118, text: label, size: 22, color: PX.lav, maxW: W - 200 });
  out.push({ kind: "text", x: LEFT + W - 24, y: 118, text: `${n(v.depth)} m`, size: 22, color: PX.gold, align: "right" });

  if (v.phase === "intro") {
    t("One letter, five categories", REEL_W / 2, 220, 32, PX.fg);
    t("20 seconds each. Rarer answers dig deeper.", REEL_W / 2, 290, 22, PX.lav, "center", "body");
    t("Tap Start", REEL_W / 2, 380, 26, PX.gold);
    return out;
  }
  if (v.phase === "reel") {
    t("?", REEL_W / 2, 250, 120, PX.gold);
    t("Drawing the letter…", REEL_W / 2, 380, 26, PX.fg);
    return out;
  }
  if (v.phase === "end" && v.end) {
    t(`${n(v.depth)} m deep`, REEL_W / 2, 230, 56, PX.gold);
    t(`${v.points} / ${v.end.max} · ${v.end.zone}`, REEL_W / 2, 320, 28, PX.fg, "center", "body");
    const rows = v.end.rows.slice(0, 5);
    panel(20 + rows.length * 72);
    rows.forEach(([cat, ans, res], i) => t(`${cat}: ${ans} ${res}`, REEL_W / 2, LOW + 46 + i * 72, 24, res === "miss" ? PX.rose : PX.mint, "center", "body"));
    return out;
  }

  wrapText(v.category, 18).slice(0, 2).forEach((l, i) => t(l, REEL_W / 2, 190 + i * 56, 48, PX.fg));
  t(`Starts with ${v.letter}`, REEL_W / 2, 320, 26, PX.gold);
  if (v.phase === "ask") t(`${v.left}s`, REEL_W / 2, 385, 28, v.left <= 5 ? PX.rose : PX.gold);

  if (v.phase === "verdict" && v.verdict) {
    const g = v.verdict;
    panel(330);
    t(g.gem ? `${g.gem}!` : "No gem", REEL_W / 2, LOW + 60, 48, g.gem ? PX.mint : PX.rose);
    if (g.tier) t(`${g.tier} · +${g.points}`, REEL_W / 2, LOW + 130, 28, PX.gold);
    if (g.text) t(`You said ${g.text}`, REEL_W / 2, LOW + 200, 26, PX.fg, "center", "body");
    if (g.note) t(g.note, REEL_W / 2, LOW + 270, 22, PX.lav, "center", "body");
    return out;
  }
  panel(220);
  t(v.phase === "judge" ? "Your answer" : "Type your answer", LEFT + 24, LOW + 36, 20, PX.lav, "left");
  t(v.typed || `${v.letter}…`, REEL_W / 2, LOW + 120, 48, PX.gold, "center", "body");
  if (v.phase === "judge") t("Checking…", REEL_W / 2, LOW + 190, 24, PX.fg);
  return out;
}
