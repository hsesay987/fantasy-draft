// Summit (the trivia board, solo) as a reel filter: the clue over the player's head; the board, the choices or the answer
// under their face. Played by tapping the filter.
import * as J from "../../topicDraft/formats/jeopardy";
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";

/** `seen`: how many answered clues the player has moved on from; one more than that shows its answer. `me`: the player
 * filming (the first player when left out); any others are AI rivals taking their turns in between. */
export type SummitView = { s: J.JeopardyState; seen: number; me?: string };

const LEFT = 24, W = REEL_W - LEFT * 2, BOTTOM_TOP = 790, BOTTOM_END = 1180;
const money = (n: number) => `${n < 0 ? "-" : ""}${Math.abs(n).toLocaleString("en-US")}M`;

/** The question box over the head: a header line and up to four lines of text. */
function head(label: string, score: string, lines: string[], big?: string, scores?: string): Shape[] {
  const out: Shape[] = [
    { kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 },
    { kind: "text", x: LEFT + 24, y: 118, text: label, size: 22, color: PX.lav, maxW: W - 220 },
    { kind: "text", x: LEFT + W - 24, y: 118, text: score, size: 22, color: PX.gold, align: "right" },
  ];
  if (big) out.push({ kind: "text", x: REEL_W / 2, y: 230, text: big, size: 56, color: PX.gold, align: "center" });
  if (scores) out.push({ kind: "text", x: REEL_W / 2, y: 400, text: scores, size: 20, color: PX.lav, align: "center", maxW: W - 48 });
  lines.slice(0, scores ? 3 : 4).forEach((l, i) => out.push({ kind: "text", x: REEL_W / 2, y: (big ? 310 : 190) + i * 48, text: l, size: big ? 28 : 32, color: PX.fg, align: "center", maxW: W - 48, font: "body" }));
  return out;
}

/** The four choices in a 2×2 grid under the face. With `shown`, the right one is green and a wrong pick red. */
function choices(c: J.Cell, live: boolean, shown: boolean): Shape[] {
  const cw = (W - 12) / 2, ch = 110;
  return c.options.flatMap((o, i) => {
    const x = LEFT + (i % 2) * (cw + 12), y = BOTTOM_TOP + Math.floor(i / 2) * (ch + 12);
    const right = shown && o === c.answer, wrong = shown && !right && o === c.picked;
    const out: Shape[] = [
      { kind: "box", x, y, w: cw, h: ch, fill: right ? PX.mint : wrong ? PX.rose : PX.ink + "cc", stroke: PX.lav, line: 3, ...(live ? { id: `opt:${i}` } : {}) },
      { kind: "text", x: x + cw / 2, y: y + (right || wrong ? 44 : ch / 2), text: o, size: 24, color: right || wrong ? PX.ink : PX.fg, align: "center", maxW: cw - 24, font: "body" },
    ];
    if (right || wrong) out.push({ kind: "text", x: x + cw / 2, y: y + 84, text: right ? "RIGHT" : "NOPE", size: 18, color: PX.ink, align: "center" });
    return out;
  });
}

function board(s: J.JeopardyState, live: boolean): Shape[] {
  const cols = J.colsOf(s), cw = (W - (cols - 1) * 8) / cols;
  const rowH = (BOTTOM_END - BOTTOM_TOP - 40 - (J.VALUES.length - 1) * 8) / J.VALUES.length;
  const out: Shape[] = [{ kind: "box", x: LEFT, y: BOTTOM_TOP, w: W, h: 34, fill: PX.ink + "cc" }];
  s.cats.forEach((name, col) => out.push({ kind: "text", x: LEFT + col * (cw + 8) + cw / 2, y: BOTTOM_TOP + 17, text: name, size: 15, color: PX.lav, align: "center", maxW: cw - 8 }));
  J.VALUES.forEach((v, row) => {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col, cell = s.cells[i]!;
      const x = LEFT + col * (cw + 8), y = BOTTOM_TOP + 40 + row * (rowH + 8);
      out.push({ kind: "box", x, y, w: cw, h: rowH, fill: cell.done ? (cell.correct ? PX.mint : PX.rose) : PX.panel, stroke: PX.lav, line: 3, ...(live && !cell.done ? { id: `cell:${i}` } : {}) });
      out.push({ kind: "text", x: x + cw / 2, y: y + rowH / 2, text: cell.done ? (cell.correct ? "WIN" : "MISS") : `${v}M`, size: 24, color: cell.done ? PX.ink : PX.gold, align: "center" });
    }
  });
  return out;
}

export function summitLayout(v: SummitView): Shape[] {
  const { s } = v;
  const me = v.me ?? s.players[0]!;
  const score = money(s.points[me] ?? 0);
  const scores = s.players.length > 1 ? s.players.map((p) => `${p} ${money(s.points[p] ?? 0)}`).join(" · ") : undefined;
  const turn = J.turnPlayer(s), mine = turn === me;
  const clueNo = `Summit · clue ${Math.min(s.resolved + 1, s.cells.length)}/${s.cells.length}`;
  if (s.done) {
    const right = s.cells.filter((c) => c.correct).length;
    return [...head("Summit", "", [`${right} of ${s.cells.length} right`], score, scores), ...board(s, false)];
  }
  if (s.active != null) {
    const c = s.cells[s.active]!;
    return [...head(mine ? `${clueNo} · ${c.cat} · ${c.value}M` : `${turn} · ${c.cat} · ${c.value}M`, score, wrapText(c.q, 30), undefined, scores), ...choices(c, mine, false)];
  }
  if (s.last != null && s.resolved > v.seen) {
    const c = s.cells[s.last]!;
    const out = [...head(c.by && c.by !== me ? `${c.by} · ${c.cat} · ${c.value}M` : `${c.cat} · ${c.value}M`, score, wrapText(c.q, 30), undefined, scores), ...choices(c, false, true)];
    const y = BOTTOM_TOP + 2 * 122;
    out.push({ kind: "box", x: LEFT, y, w: W * 0.45, h: 80, fill: PX.ink + "dd" });
    out.push({ kind: "text", x: LEFT + W * 0.225, y: y + 40, text: c.correct ? `+${c.value}M` : `-${c.value}M`, size: 30, color: c.correct ? PX.mint : PX.rose, align: "center" });
    out.push({ kind: "box", x: LEFT + W * 0.5, y, w: W * 0.5, h: 80, fill: PX.gold, id: "continue" });
    out.push({ kind: "text", x: LEFT + W * 0.75, y: y + 40, text: "Continue", size: 26, color: PX.ink, align: "center" });
    return out;
  }
  return [...head(clueNo, score, [mine ? "Pick a clue" : `${turn} is picking…`], undefined, scores), ...board(s, mine)];
}
