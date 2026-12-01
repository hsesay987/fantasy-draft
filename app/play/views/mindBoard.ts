// Mind Link's pure helpers for the room screens: the phase line and clock, the chain so far, the reveal's groups and
// the result.
import { matchKey } from "../../topicDraft/dodge/rules";
import { ranked, type MLRound, type MLState, type MLView } from "../../topicDraft/formats/mindlink";
import { ANSWER_MS, MAX_ROUNDS, START_MS, VOTE_MS } from "../../topicDraft/mindlink/rules";
import { own } from "../../topicDraft/party/own";

/** The vote picking typed start words: there are no words in play yet. */
export const isStartVote = (s: Pick<MLView, "phase" | "words">) => s.phase === "vote" && s.words.length === 0;

/** The screen's phase line. */
export function mlPhase(s: Pick<MLView, "phase" | "round" | "words" | "done">): string {
  if (s.done) return "Final scores";
  if (s.phase === "start") return "Start words";
  if (isStartVote(s)) return "Start words · Vote";
  const r = `Round ${s.round + 1} of ${MAX_ROUNDS}`;
  return s.phase === "judge" ? `${r} · Checking close calls` : s.phase === "vote" ? `${r} · Vote` : s.phase === "reveal" ? `${r} · Reveal` : r;
}

/** The clock for typing start words, answering and voting (without the server's grace). Judge and reveal have none. */
export function mlClock(s: Pick<MLView, "phase" | "phaseAt" | "done">): { deadline: number; total: number } | null {
  if (s.done) return null;
  const total = s.phase === "start" ? START_MS : s.phase === "answer" ? ANSWER_MS : s.phase === "vote" ? VOTE_MS : 0;
  return total ? { deadline: s.phaseAt + total, total } : null;
}

/** Every round's words in order, round 1 first, plus the round in play when history doesn't hold it yet. */
export function chainRows(s: Pick<MLView, "history" | "words" | "round">): { round: number; words: string[] }[] {
  const rows = s.history.map((h, i) => ({ round: i + 1, words: h.words }));
  if (s.words.length && s.history.length <= s.round) rows.push({ round: s.round + 1, words: s.words });
  return rows;
}

export type RevealGroup = { word: string; players: string[]; tag: "match" | "solo" | "used" | "blank" };

/** A round's answers for the reveal: matches, lone words, echoes ("Already used") and blanks, biggest first. */
export function revealGroups(r: MLRound): RevealGroup[] {
  const rows: RevealGroup[] = r.groups.map((g) => ({ word: g.lead, players: [...g.members], tag: g.members.length > 1 ? "match" : "solo" }));
  const echoes = new Map<string, RevealGroup>();
  for (const p of r.echo) {
    const text = own(r.answers, p) ?? "";
    const k = matchKey(text);
    const g = echoes.get(k);
    if (g) g.players.push(p);
    else echoes.set(k, { word: text, players: [p], tag: "used" });
  }
  rows.push(...echoes.values());
  if (r.blank.length) rows.push({ word: "", players: [...r.blank], tag: "blank" });
  // Array sort is stable: equal sizes keep groups, then echoes, then blanks.
  return rows.sort((a, b) => b.players.length - a.players.length);
}

/** Final standings. `ranked` reads only players and points, which a seat's view carries. */
export const mlRanked = (s: MLView) => ranked(s as unknown as MLState);

/** Team mode: "Linked in R rounds!" or "No link this time". Points mode: "{name} wins!" or "It's a tie!". */
export function mlHeadline(s: MLView): string {
  if (s.mode === "team") {
    const at = s.history.findIndex((h) => h.linked);
    return s.won && at >= 0 ? `Linked in ${at + 1} ${at === 0 ? "round" : "rounds"}!` : "No link this time";
  }
  const first = mlRanked(s).filter((r) => r.place === 1);
  return first.length === 1 ? `${first[0]!.name} wins!` : "It's a tie!";
}
