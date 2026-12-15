// Vote games as a reel filter, for one player filming one card on their own phone in a room: the card over their head,
// the two ballots at the bottom, then their guesses, then the booths opening.
import type { Side, VoteState } from "../../topicDraft/formats/vote";
import { has, own } from "../../topicDraft/party/own";
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";

/** What one player's phone knows: the game as the server sent it to them, who they are, and who has left. */
export type VoteReelView = { s: VoteState; me: string; title: string; gone: string[] };

const LEFT = 24, W = REEL_W - LEFT * 2;

export function voteLayout(v: VoteReelView): Shape[] {
  const { s, me } = v;
  const card = s.cards[s.round];
  if (!card) return [];
  const reveal = s.phase === "reveal" ? s.history[s.history.length - 1] ?? null : null;
  const mine = own(s.votes, me) ?? (reveal ? own(reveal.votes, me) : undefined);
  const out: Shape[] = [];

  // The card, in a box over the head.
  out.push({ kind: "box", x: LEFT, y: 80, w: W, h: 340, fill: PX.ink + "cc", stroke: PX.gold, line: 6 });
  out.push({ kind: "text", x: LEFT + 24, y: 118, text: v.title, size: 22, color: PX.lav, maxW: W - 260 });
  out.push({ kind: "text", x: LEFT + W - 24, y: 118, text: `Card ${s.round + 1} of ${s.total}`, size: 22, color: PX.lav, align: "right" });
  wrapText(card.prompt, 30).slice(0, 5).forEach((l, i) => out.push({ kind: "text", x: REEL_W / 2, y: 190 + i * 48, text: l, size: 34, color: PX.fg, align: "center", maxW: W - 48, font: "body" }));

  // The ballots: tappable while this player still has to vote; counts and the truth only once the booths open.
  const open = reveal && s.showVotes ? reveal.votes : null;
  const count = (side: Side) => (open ? Object.values(open).filter((x) => x === side).length : 0);
  // In the guess phase the ballots make way for the guess sheet, which names both sides.
  const ballotTop = 880, ballotH = 110;
  if (s.phase !== "guess") (["a", "b"] as const).forEach((side, i) => {
    const y = ballotTop + i * (ballotH + 14);
    const truth = !!reveal && card.answer === side;
    const marked = mine === side;
    const live = s.phase === "vote" && !mine;
    out.push({ kind: "box", x: LEFT, y, w: W, h: ballotH, fill: truth ? PX.mint : marked ? PX.panel2 : PX.ink + "cc", stroke: marked ? PX.gold : PX.lav, line: marked ? 6 : 3, ...(live ? { id: `side:${side}` } : {}) });
    out.push({ kind: "box", x: LEFT + 20, y: y + ballotH / 2 - 22, w: 44, h: 44, fill: PX.fg });
    if (marked) out.push({ kind: "text", x: LEFT + 42, y: y + ballotH / 2, text: "X", size: 28, color: PX.ink, align: "center" });
    out.push({ kind: "text", x: LEFT + 84, y: y + ballotH / 2, text: `${side.toUpperCase()}  ${side === "a" ? card.a : card.b}`, size: 30, color: truth ? PX.ink : PX.fg, maxW: W - 200, font: "body" });
    if (open) out.push({ kind: "text", x: LEFT + W - 28, y: y + ballotH / 2, text: String(count(side)), size: 34, color: truth ? PX.ink : PX.gold, align: "right" });
    else if (truth) out.push({ kind: "text", x: LEFT + W - 28, y: y + ballotH / 2, text: "TRUE", size: 22, color: PX.ink, align: "right" });
  });

  if (s.phase === "vote") {
    const waiting = s.players.filter((p) => !v.gone.includes(p) && !has(s.votes, p)).length;
    out.push({ kind: "box", x: LEFT + 60, y: 792, w: W - 120, h: 72, fill: PX.ink + "cc" });
    out.push({ kind: "text", x: REEL_W / 2, y: 828, text: mine ? `Waiting for ${waiting} more…` : "Pick a side", size: 28, color: PX.fg, align: "center", maxW: W - 160 });
  }

  if (s.phase === "guess") {
    const targets = own(s.targets, me) ?? [];
    const guessed = own(s.guesses, me) ?? {};
    out.push({ kind: "box", x: LEFT, y: 790, w: W, h: 390, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    out.push({ kind: "text", x: REEL_W / 2, y: 818, text: targets.length ? "How did they vote?" : "You sat this one out", size: 26, color: PX.gold, align: "center" });
    out.push({ kind: "text", x: REEL_W / 2, y: 852, text: `A ${card.a}  ·  B ${card.b}`, size: 20, color: PX.lav, align: "center", maxW: W - 40, font: "body" });
    targets.slice(0, 4).forEach((t, i) => {
      const y = 876 + i * 74;
      const got = own(guessed, t);
      out.push({ kind: "text", x: LEFT + 28, y: y + 32, text: t, size: 28, color: PX.fg, maxW: W - 260, font: "body" });
      (["a", "b"] as const).forEach((side, k) => {
        const x = LEFT + W - 200 + k * 96;
        out.push({ kind: "box", x, y, w: 80, h: 64, fill: got === side ? PX.gold : PX.panel, stroke: PX.lav, line: 3, ...(got ? {} : { id: `guess:${i}:${side}` }) });
        out.push({ kind: "text", x: x + 40, y: y + 32, text: side.toUpperCase(), size: 28, color: got === side ? PX.ink : PX.fg, align: "center" });
      });
    });
  }

  if (reveal) {
    const gain = own(reveal.gained, me) ?? 0;
    const head = card.answer ? (card.answer === "a" ? "It really happened." : "Made up!") : "Votes are in.";
    out.push({ kind: "box", x: LEFT, y: 786, w: W, h: 86, fill: PX.ink + "dd", stroke: gain > 0 ? PX.gold : PX.lav, line: 4 });
    out.push({ kind: "text", x: REEL_W / 2, y: 810, text: head, size: 24, color: PX.fg, align: "center", maxW: W - 40 });
    if (has(s.votes, me) || has(reveal.votes, me)) out.push({ kind: "text", x: REEL_W / 2, y: 848, text: gain > 0 ? `+${gain} for you` : "No point this time", size: 28, color: gain > 0 ? PX.gold : PX.dim, align: "center" });
  }
  return out;
}
