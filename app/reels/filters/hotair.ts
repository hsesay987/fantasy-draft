// Hot Air (the survey game, solo) as a reel filter: the question over the player's head, the board of five under their
// face. Answers are typed in a box under the video; Continue after a round is tapped on the filter.
import * as FD from "../../topicDraft/formats/feud";
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";

/** `seen`: how many finished rounds the player has moved on from; one more than that shows that round's full board. */
/** `me`: the player filming (the first player when left out); any others are AI rivals taking turns in between. */
export type HotAirView = { s: FD.FeudState; seen: number; me?: string };

const LEFT = 24, W = REEL_W - LEFT * 2, BOARD_TOP = 790, ROW_H = 66, ROW_GAP = 10;

function head(label: string, right: string, lines: string[], foot?: Shape[]): Shape[] {
  const out: Shape[] = [
    { kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 },
    { kind: "text", x: LEFT + 24, y: 118, text: label, size: 22, color: PX.lav, maxW: W - 240 },
    { kind: "text", x: LEFT + W - 24, y: 118, text: right, size: 22, color: PX.gold, align: "right" },
  ];
  lines.slice(0, 3).forEach((l, i) => out.push({ kind: "text", x: REEL_W / 2, y: 190 + i * 48, text: l, size: 32, color: PX.fg, align: "center", maxW: W - 48, font: "body" }));
  return [...out, ...(foot ?? [])];
}

/** The five answers, best first. `all` shows the ones nobody named too, in rose. */
function board(r: FD.FeudRound, all: boolean): Shape[] {
  return r.board.flatMap((a, i) => {
    const y = BOARD_TOP + i * (ROW_H + ROW_GAP), hit = !!r.found[a], open = hit || all;
    return [
      { kind: "box", x: LEFT, y, w: W, h: ROW_H, fill: hit ? PX.mint : all ? PX.rose : PX.ink + "cc", stroke: PX.lav, line: 3 },
      { kind: "text", x: LEFT + 22, y: y + ROW_H / 2, text: String(i + 1), size: 24, color: open ? PX.ink : PX.gold },
      { kind: "text", x: LEFT + 70, y: y + ROW_H / 2, text: open ? a : "????", size: 26, color: open ? PX.ink : PX.fg, maxW: W - 220, font: open ? "body" : undefined },
      { kind: "text", x: LEFT + W - 22, y: y + ROW_H / 2, text: hit ? `+${FD.BOARD_POINTS[i]}` : all ? "missed" : String(FD.BOARD_POINTS[i]), size: 22, color: open ? PX.ink : PX.lav, align: "right" },
    ] as Shape[];
  });
}

const misses = (r: FD.FeudRound, y = 400): Shape[] =>
  r.wrong.length ? [{ kind: "text", x: REEL_W / 2, y, text: `Not on the board: ${r.wrong.slice(-3).join(", ")}`, size: 20, color: PX.rose, align: "center", maxW: W - 48 }] : [];

export function hotairLayout(v: HotAirView): Shape[] {
  const { s } = v;
  const me = v.me ?? s.players[0]!;
  const pts = `${s.points[me] ?? 0} pts`;
  const duel = s.players.length > 1;
  const scores: Shape[] = duel ? [{ kind: "text", x: REEL_W / 2, y: 330, text: s.players.map((p) => `${p} ${s.points[p] ?? 0}`).join(" · "), size: 20, color: PX.lav, align: "center", maxW: W - 48 }] : [];
  const last = s.rounds[s.rounds.length - 1];
  if (s.done && last) {
    const found = s.rounds.reduce((n, r) => n + Object.keys(r.found).length, 0), total = s.rounds.reduce((n, r) => n + r.board.length, 0);
    return [
      ...head("Hot Air", "", [], [
        { kind: "text", x: REEL_W / 2, y: 230, text: pts, size: 56, color: PX.gold, align: "center" },
        { kind: "text", x: REEL_W / 2, y: 310, text: `${found} of ${total} answers found`, size: 28, color: PX.fg, align: "center", font: "body" },
        ...(duel ? [{ ...scores[0]!, y: 380 }] : []),
      ]),
      ...board(last, true),
    ];
  }
  if (s.round > v.seen && s.round > 0) {
    const r = s.rounds[s.round - 1]!;
    return [
      ...head("Round over", pts, wrapText(r.q, 30).slice(0, 2), [
        { kind: "box", x: LEFT + W / 2 - 140, y: 340, w: 280, h: 72, fill: PX.gold, id: "continue" },
        { kind: "text", x: REEL_W / 2, y: 376, text: "Continue", size: 26, color: PX.ink, align: "center" },
      ]),
      ...board(r, true),
    ];
  }
  const r = s.rounds[s.round]!;
  const turn = FD.turnPlayer(s);
  const whose: Shape[] = duel ? [{ kind: "text", x: REEL_W / 2, y: 366, text: turn === me ? "Your turn" : `${turn} is answering…`, size: 22, color: turn === me ? PX.mint : PX.gold, align: "center" }] : [];
  return [
    ...head(`Hot Air · round ${s.round + 1}/${s.rounds.length} · ${pts}`, `Strikes ${r.strikes}/${FD.MAX_STRIKES}`, wrapText(r.q, 30).slice(0, duel ? 2 : 3), [...scores, ...whose, ...misses(r, duel ? 404 : 400)]),
    ...board(r, false),
  ];
}
