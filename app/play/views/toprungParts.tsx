"use client";

// Top Rung rooms: the pieces the phone and the big screen share. The question with its four options, the lifeline row
// and the ladder with everyone's name chip on their rung. The option and lifeline look is the solo climb's.
import { Sprite } from "../../components/pixel/Sprite";
import { strikeX } from "../../components/pixel/sprites";
import type { Climber, TRView } from "../../topicDraft/formats/toprung";
import type { Lifeline } from "../../topicDraft/toprung/ladder";
import type { TierQuestion } from "../../topicDraft/trivia/tiers";
import { own } from "../../topicDraft/party/own";
import { LIFELINES, TICK } from "../../toprung/lifelines";
import { playerSprite } from "./partyBits";
import { ladderRows } from "./toprungBoard";

const pts = (n: number) => n.toLocaleString("en-US");

/**
 * The question and its options. While asking, `answer` is "" so no option stands out but the player's own pick. Once
 * the answer is in, the right option turns green and a wrong pick red.
 */
export function TrQuestion({ q, pick, hidden = [], poll = null, onPick, disabled, big }: {
  q: TierQuestion; pick: string | null; hidden?: string[]; poll?: Record<string, number> | null;
  onPick?: (o: string) => void; disabled: boolean; big?: boolean;
}) {
  const revealed = q.answer !== "";
  return (
    <section className={`tr-ask ${big ? "trr-big" : ""}`} aria-label="Question">
      <h2>{q.q}</h2>
      <ul className="tr-opts">
        {q.options.map((o) => {
          const gone = hidden.includes(o);
          const share = !gone && poll ? poll[o] ?? null : null;
          const picked = pick === o;
          const isRight = revealed && o === q.answer;
          const isWrong = revealed && picked && !isRight;
          return (
            <li key={o}>
              <button type="button" disabled={disabled || gone} onClick={() => onPick?.(o)}
                className={`tr-opt ${gone ? "gone" : ""} ${!revealed && picked ? "held" : ""} ${isRight ? "right" : ""} ${isWrong ? "wrong" : ""} ${revealed && !isRight && !isWrong ? "idle" : ""}`}>
                <span className="tx">{o}</span>
                {isRight && <span className="tag"><Sprite sprite={TICK} size={14} /> {picked ? "RIGHT" : "THE ANSWER"}</span>}
                {isWrong && <span className="tag"><Sprite sprite={strikeX(true)} size={14} /> YOUR PICK</span>}
                {share !== null && <span className="tr-bar" aria-label={`${share}% of the crowd`} role="img"><i style={{ width: `${share}%` }} /><b>{share}%</b></span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The three lifelines, once each per climb. Swap is off on a rung with no spare question (`swapReady` false). */
export function TrLifelines({ c, swapReady, disabled, onUse }: { c: Climber; swapReady: boolean; disabled: boolean; onUse: (l: Lifeline) => void }) {
  return (
    <ul className="tr-lifes" aria-label="Lifelines, once each per climb">
      {LIFELINES.map((l) => {
        const used = c.used.includes(l.id);
        const spare = l.id === "swap" && !swapReady;
        const state = used ? "used" : spare ? "none" : "ready";
        return (
          <li key={l.id}>
            <button type="button" disabled={disabled || state !== "ready"} onClick={() => onUse(l.id)} title={l.help} className={`tr-life ${state}`}>
              <Sprite sprite={l.icon} size={27} />
              <span>{l.label}</span>
              {state !== "ready" && <em>{used ? "Used" : "None spare"}</em>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const STATUS_WORD: Record<Climber["status"], string> = { climbing: "climbing", fell: "fell", walked: "walked", top: "at the top" };

/** The ladder from the top rung down to the ground, each player's chip on the rung they stand on. */
export function TrLadder({ s, me, gone = [] }: { s: TRView; me?: string | null; gone?: string[] }) {
  return (
    <ol className="trr-ladder" aria-label="The ladder">
      {ladderRows(s).map((r) => (
        <li key={r.rung} className={`${r.ledge ? "ledge" : ""} ${r.rung === 0 ? "ground" : ""} ${!s.done && r.rung === s.rung ? "now" : ""}`}>
          <span className="rg">{r.rung === 0 ? "Ground" : r.rung}</span>
          <span className="pt">{pts(r.points)}{r.ledge && <em> ledge</em>}</span>
          <span className="who">
            {r.here.map((p) => {
              const st = own(s.climbers, p)?.status ?? "climbing";
              return (
                <span key={p} className={`trr-chip ${st} ${p === me ? "me" : ""} ${gone.includes(p) ? "is-gone" : ""}`}>
                  <Sprite sprite={playerSprite(s.players.indexOf(p))} size={16} />
                  <span className="nm">{p}</span>
                  <span className="sr-only">, {STATUS_WORD[st]}</span>
                </span>
              );
            })}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Who climbed, lost a life, fell and walked on the rung just closed. */
export function TrOutcome({ o }: { o: { climbed: string[]; missed?: string[]; fell: string[]; walked: string[] } }) {
  const line = (label: string, names: string[], cls: string) => names.length > 0 && <p className={`trr-out ${cls}`}><b>{label}</b> {names.join(", ")}</p>;
  return (
    <div className="trr-outcome" role="status">
      {line("Climbed:", o.climbed, "up")}
      {line("Lost a life:", o.missed ?? [], "down")}
      {line("Fell:", o.fell, "down")}
      {line("Walked:", o.walked, "walk")}
      {o.climbed.length + (o.missed?.length ?? 0) + o.fell.length + o.walked.length === 0 && <p className="trr-out">Nobody was climbing.</p>}
    </div>
  );
}
