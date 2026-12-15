// Top Rung as a reel filter: the question over the player's head, the four answers at the bottom, the ladder up the right.
import { LADDER, LEDGES, type RungState } from "../../toprung/engine";
import { REEL_W } from "../frame";
import { PX, type Shape } from "../shapes";

/** What the solo screen is showing: the climb, and an answer being held ("the ladder creaks") or revealed. */
export type TRView = { s: RungState; beat: { was: RungState; choice: string; open: boolean } | null };

const LEFT = 24, LADDER_X = 624, OPT_W = LADDER_X - LEFT * 2, OPT_H = 74, OPT_GAP = 12, OPT_TOP = 800;

/** Greedy word wrap by character count; a word longer than the line gets a line of its own. */
export function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

function ladder(cleared: number, current: number | null): Shape[] {
  const top = 470, bottom = 1170, n = LADDER.length, h = (bottom - top) / n;
  return LADDER.flatMap((pts, i) => {
    const y = bottom - (i + 1) * h;
    const done = i < cleared, now = current === i + 1, ledge = LEDGES.includes(i + 1);
    return [
      { kind: "box", x: LADDER_X, y: y + 4, w: 72, h: h - 8, fill: done ? PX.gold : PX.ink + "aa", stroke: now ? PX.rose : ledge ? PX.mint : PX.lav, line: now ? 6 : 3 } as Shape,
      ...(now || done ? [{ kind: "text", x: LADDER_X + 36, y: y + h / 2, text: pts >= 1000 ? `${pts / 1000}k` : String(pts), size: 18, color: done ? PX.ink : PX.fg, align: "center" } as Shape] : []),
    ];
  });
}

export function toprungLayout(v: TRView): Shape[] {
  const { s, beat } = v;
  const live = s.status === "climbing" && !beat;
  const from = beat ? beat.was : s;
  const choice = beat ? beat.choice : s.status === "fell" ? s.picks[s.picks.length - 1] ?? null : null;
  const asked = s.status === "top" && !beat ? null : from.questions[from.rung - 1] ?? null;
  const revealed = beat ? beat.open : !live;
  const view = beat && !beat.open ? beat.was : s;
  const cleared = view.status === "top" ? view.questions.length : view.rung - 1;
  const out: Shape[] = [];

  // The question, in a box over the head.
  const lines = asked ? wrapText(asked.q, 30).slice(0, 5) : [];
  out.push({ kind: "box", x: LEFT, y: 80, w: REEL_W - LEFT * 2, h: 360, fill: PX.ink + "cc", stroke: PX.gold, line: 6 });
  out.push({ kind: "text", x: LEFT + 24, y: 118, text: `Top Rung · rung ${from.rung} · ${LADDER[from.rung - 1]!.toLocaleString("en-US")}`, size: 22, color: PX.lav });
  lines.forEach((l, i) => out.push({ kind: "text", x: REEL_W / 2, y: 190 + i * 48, text: l, size: 34, color: PX.fg, align: "center", maxW: REEL_W - LEFT * 4, font: "body" }));

  if (asked) {
    asked.options.forEach((o, i) => {
      const gone = from.hidden.includes(o);
      if (gone) return;
      const right = revealed && o === asked.answer;
      const wrong = revealed && o === choice && !right;
      const held = !revealed && o === choice;
      const y = OPT_TOP + i * (OPT_H + OPT_GAP);
      out.push({ kind: "box", x: LEFT, y, w: OPT_W, h: OPT_H, fill: right ? PX.mint : wrong ? PX.rose : held ? PX.panel2 : PX.ink + "cc", stroke: held ? PX.gold : PX.lav, line: held ? 6 : 3, ...(live ? { id: `opt:${i}` } : {}) });
      out.push({ kind: "text", x: LEFT + 24, y: y + OPT_H / 2, text: o, size: 30, color: right || wrong ? PX.ink : PX.fg, maxW: OPT_W - (right || wrong ? 170 : 48), font: "body" });
      if (right) out.push({ kind: "text", x: LEFT + OPT_W - 20, y: y + OPT_H / 2, text: "RIGHT", size: 20, color: PX.ink, align: "right" });
      if (wrong) out.push({ kind: "text", x: LEFT + OPT_W - 20, y: y + OPT_H / 2, text: "NOPE", size: 20, color: PX.ink, align: "right" });
    });
  }

  if (beat?.open && s.status === "climbing") {
    out.push({ kind: "box", x: LEFT + 80, y: 700, w: OPT_W - 160, h: 80, fill: PX.gold, id: "next" });
    out.push({ kind: "text", x: LEFT + OPT_W / 2, y: 740, text: "Next rung", size: 28, color: PX.ink, align: "center" });
  } else if (s.status !== "climbing" && (!beat || beat.open)) {
    const title = s.status === "fell" ? `Fell at rung ${s.rung}` : s.status === "walked" ? `Walked away at rung ${s.rung}` : "Top Rung!";
    out.push({ kind: "box", x: LEFT, y: 620, w: OPT_W, h: 150, fill: PX.ink + "dd", stroke: s.status === "fell" ? PX.rose : PX.gold, line: 6 });
    out.push({ kind: "text", x: LEFT + OPT_W / 2, y: 670, text: title, size: 32, color: PX.fg, align: "center", maxW: OPT_W - 32 });
    out.push({ kind: "text", x: LEFT + OPT_W / 2, y: 725, text: `${s.points.toLocaleString("en-US")} points`, size: 30, color: PX.gold, align: "center" });
  }

  out.push(...ladder(cleared, live || (beat && !beat.open) ? view.rung : null));
  return out;
}
