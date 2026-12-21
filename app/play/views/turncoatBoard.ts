// Turncoat's pure helpers for the room screens: the phase line and clock, what a reveal says, and the coats.
import { hero, type Sprite } from "../../components/pixel/sprites";
import { flip, phaseMs, speakerNow, type Side, type TurncoatRound, type TurncoatView } from "../../topicDraft/formats/turncoat";
import { own } from "../../topicDraft/party/own";

export const STEP: Record<TurncoatView["phase"], string> = { pick: "Pick a side", role: "Secret cards", case: "Make your case", open: "Argue it out", vote: "Who's faking?", reveal: "The reveal" };

export const tcPhase = (s: Pick<TurncoatView, "round" | "total" | "phase" | "done">) =>
  s.done ? "Final scores" : `Round ${s.round + 1} of ${s.total} · ${STEP[s.phase]}`;

export const tcClock = (s: Pick<TurncoatView, "phase" | "phaseAt" | "done">): { deadline: number; total: number } | null =>
  s.done ? null : { deadline: s.phaseAt + phaseMs(s.phase), total: phaseMs(s.phase) };

export const tcSpeaker = (s: Pick<TurncoatView, "phase" | "order" | "speaker" | "done">) => (s.done ? null : speakerNow(s));

export const COATS: Record<Side, string> = { a: "#ff8a3d", b: "#3fb6ff" };
const PLAIN = "#8a93a8";
/** The player in seat `i`, wearing the coat of the side they argue. */
export const coated = (i: number, side?: Side): Sprite => { const h = hero(i); return { rows: h.rows, pal: { ...h.pal, b: side ? COATS[side] : PLAIN } }; };

export const sideText = (q: { a: string; b: string }, side: Side) => q[side];

/** The reveal's headline and the line under it. */
export function verdict(r: TurncoatRound): { title: string; line: string } {
  if (r.calledOff === "picks") return { title: "Round called off", line: "Too few people picked a side. Nobody scores." };
  if (r.calledOff === "left") return { title: "Round called off", line: `${r.turncoat} was the turncoat, and they left. Nobody scores.` };
  const real = own(r.picks, r.turncoat!)!;
  return {
    title: r.caught ? `Caught! It was ${r.turncoat}` : `${r.turncoat} got away with it`,
    line: `Argued "${sideText(r.question, flip(real))}". Really picked "${sideText(r.question, real)}".`,
  };
}
