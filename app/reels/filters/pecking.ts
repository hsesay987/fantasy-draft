// Pecking Order (solo and the Daily) as a reel filter: the question and the clock over the player's head; the pick being
// made, then the answer and the points, under their face. Picking happens under the video, which the recording leaves out.
import { QUESTION_MS, REVEAL_MS, type PeckScore, type PeckView } from "../../topicDraft/formats/pecking";
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";

/** `v` is the game as the player may see it (the answer stays out until the reveal); `rank` and `text` are the pick so far. */
export type PeckReelView = { v: PeckView; me: string; rank: number; text: string; now: number };

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790;
type Q = PeckView["questions"][number];
const span = (s: [number, number]) => (s[0] === s[1] ? `#${s[0]}` : `#${s[0]}-${s[1]}`);
const prompt = (q: Q) => (q.kind === "rank" ? `Where does ${q.item} rank by ${q.stat}?` : `Who's #${q.at} by ${q.stat}?`);
const guess = (sc: PeckScore | undefined) => (!sc ? "No answer" : sc.guess != null ? `#${sc.guess}` : sc.name || "No answer");
const n = (x: number) => x.toLocaleString("en-US");

function head(label: string, right: string, lines: Shape[]): Shape[] {
  return [
    { kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 },
    { kind: "text", x: LEFT + 24, y: 118, text: label, size: 22, color: PX.lav, maxW: W - 200 },
    { kind: "text", x: LEFT + W - 24, y: 118, text: right, size: 22, color: PX.gold, align: "right" },
    ...lines,
  ];
}

export function peckingLayout(p: PeckReelView): Shape[] {
  const { v, me } = p;
  const pts = v.points[me] ?? 0;
  if (v.done) {
    const max = v.questions.length * 100;
    const out = head("Pecking Order", "", [
      { kind: "text", x: REEL_W / 2, y: 230, text: `${n(pts)} / ${n(max)}`, size: 56, color: PX.gold, align: "center" },
      { kind: "text", x: REEL_W / 2, y: 320, text: pts >= max * 0.8 ? "Sharp eye." : pts >= max * 0.5 ? "Solid roost." : pts >= max * 0.25 ? "A few feathers ruffled." : "Back to the nest.", size: 28, color: PX.fg, align: "center", font: "body" },
    ]);
    const rows = v.questions.slice(0, 5);
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 20 + rows.length * 72, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    rows.forEach((q, i) => {
      const sc = v.history[i]?.scores[me], won = sc?.points ?? 0;
      const label = !q.answer ? prompt(q) : q.kind === "rank" ? `${q.item} ${span(q.answer.span)}` : `#${q.at} ${q.answer.names[0]}`;
      out.push({ kind: "text", x: REEL_W / 2, y: LOW + 46 + i * 72, text: `${label} · +${won}`, size: 24, color: won > 0 ? PX.mint : PX.rose, align: "center", maxW: W - 40, font: "body" });
    });
    return out;
  }
  const q = v.questions[v.round]!;
  const asking = v.phase === "question";
  const left = Math.max(0, Math.ceil((v.phaseAt + (asking ? QUESTION_MS : REVEAL_MS) - p.now) / 1000));
  const lines: Shape[] = wrapText(prompt(q), 24).slice(0, 3).map((l, i) => ({ kind: "text", x: REEL_W / 2, y: 180 + i * 46, text: l, size: 34, color: PX.fg, align: "center", maxW: W - 48 }));
  lines.push({ kind: "text", x: REEL_W / 2, y: 340, text: `${q.title} · ${n(q.size)} ranked`, size: 20, color: PX.lav, align: "center", maxW: W - 48, font: "body" });
  if (asking) lines.push({ kind: "text", x: REEL_W / 2, y: 390, text: `${left}s`, size: 26, color: left <= 5 ? PX.rose : PX.gold, align: "center" });
  const out = head(`Pecking Order · ${v.round + 1}/${v.total}`, `${n(pts)} pts`, lines);
  if (asking) {
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 220, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    if (q.kind === "rank") {
      out.push({ kind: "text", x: REEL_W / 2, y: LOW + 70, text: `#${p.rank} of ${n(q.size)}`, size: 56, color: PX.gold, align: "center" });
      const sx = LEFT + 40, sw = W - 80, at = sx + ((Math.min(q.size, Math.max(1, p.rank)) - 1) / Math.max(1, q.size - 1)) * sw;
      out.push({ kind: "box", x: sx, y: LOW + 150, w: sw, h: 14, fill: PX.panel });
      out.push({ kind: "box", x: at - 8, y: LOW + 132, w: 16, h: 50, fill: PX.gold });
    } else {
      out.push({ kind: "text", x: LEFT + 24, y: LOW + 36, text: "Your answer", size: 20, color: PX.lav });
      out.push({ kind: "text", x: REEL_W / 2, y: LOW + 120, text: p.text || "…", size: 44, color: PX.gold, align: "center", maxW: W - 48, font: "body" });
    }
    return out;
  }
  const sc = v.history[v.history.length - 1]?.scores[me];
  const won = sc?.points ?? 0;
  out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 300, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
  const answer = !q.answer ? "" : q.kind === "rank" ? `Answer: ${span(q.answer.span)}` : `#${q.at} is ${q.answer.names.join(" / ")}`;
  out.push({ kind: "text", x: REEL_W / 2, y: LOW + 60, text: answer, size: 36, color: PX.gold, align: "center", maxW: W - 48, font: q.kind === "name" ? "body" : undefined });
  out.push({ kind: "text", x: REEL_W / 2, y: LOW + 140, text: `You: ${guess(sc)}`, size: 28, color: PX.fg, align: "center", maxW: W - 48, font: "body" });
  out.push({ kind: "text", x: REEL_W / 2, y: LOW + 220, text: `+${won}`, size: 48, color: won > 0 ? PX.mint : PX.rose, align: "center" });
  return out;
}
