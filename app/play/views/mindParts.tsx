"use client";

// Mind Link's display parts: the words as chips, the chain so far, the reveal's groups and the standings.
import type { MLRound, MLView } from "../../topicDraft/formats/mindlink";
import { chainRows, mlRanked, revealGroups, type RevealGroup } from "./mindBoard";

/** Words as big chips: the words in play, or the next round's. */
export function WordChips({ words, big = false, label }: { words: string[]; big?: boolean; label: string }) {
  return (
    <ul className={`ml-words ${big ? "big" : ""}`} aria-label={label}>
      {words.map((w) => <li key={w} className="ml-word">{w}</li>)}
    </ul>
  );
}

/** Every round's words, round 1 at the top. */
export function Chain({ s }: { s: MLView }) {
  const rows = chainRows(s);
  if (!rows.length) return null;
  return (
    <section className="px-box dg-card" aria-label="The chain so far">
      <h3 className="dg-eyebrow">The chain</h3>
      <ol className="ml-chain">
        {rows.map((r) => (
          <li key={r.round}>
            <span className="rd">R{r.round}</span>
            <span className="ws">{r.words.map((w) => <span key={w} className="ml-chip">{w}</span>)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const TAG_TEXT: Record<RevealGroup["tag"], string> = { match: "Match", solo: "No match", used: "Already used", blank: "No answer" };

/** Who typed what, grouped by match, biggest group first. Points mode shows what each group scored. */
export function Reveal({ r, me, points, big }: { r: MLRound; me: string | null; points: boolean; big: boolean }) {
  const name = (p: string) => (p === me ? `${p} (you)` : p);
  return (
    <section className={`px-box dg-card ml-reveal ${big ? "big" : ""}`} aria-label="The answers">
      <ul className="ml-groups">
        {revealGroups(r).map((g, i) => (
          <li key={`${i}:${g.word}`} className={`dg-flip ml-group ${g.tag}`} style={{ animationDelay: `${0.25 * i}s` }}>
            <p className="txt">{g.tag === "blank" ? "—" : g.word}</p>
            <p className="as">{g.players.map(name).join(", ")}</p>
            <span className="badge">{g.tag === "match" ? `${TAG_TEXT.match} ×${g.players.length}` : TAG_TEXT[g.tag]}{points && g.tag === "match" ? ` · +${g.players.length - 1} each` : ""}</span>
          </li>
        ))}
      </ul>
      {r.judged.length > 0 && <p className="dg-msg">The judge counted some close spellings as the same word.</p>}
      {r.unchecked && <p className="dg-msg">Some close spellings weren&apos;t checked, so they count as different words.</p>}
    </section>
  );
}

/** Points mode: everyone by points, ties sharing a place. */
export function Standings({ s, me }: { s: MLView; me: string | null }) {
  return (
    <section className="px-box dg-card" aria-label="Scores">
      <ol className="dg-scores">
        {mlRanked(s).map((r) => (
          <li key={r.name} className={r.name === me ? "me" : ""}><span className="pl">#{r.place}</span><span className="n">{r.name}{r.name === me ? " (you)" : ""}</span><b>{r.points}</b></li>
        ))}
      </ol>
    </section>
  );
}
