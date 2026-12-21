"use client";

import { useEffect, useMemo, useRef } from "react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import type { Item } from "../topicDraft/types";
import type { Column } from "./data";
import { MAX_GUESSES, type Hint } from "./engine";
import { SCENE, STRIKE, heatOf, isOver, report, spot } from "./strike";
import { drawScene, type End } from "./strikeScene";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The endings settle into a still picture after this long. */
const SETTLED = 20_000;
const pct = (n: number, of: number) => `${(n / of) * 100}%`;

type Props = {
  /** Every guess so far, including the one in the air. */
  hints: Hint[];
  columns?: Column[];
  /** The guess still falling, if any: its result stays secret until it lands. */
  flying?: string | null;
  /** The newest guess made on this visit, so restored guesses sit still. */
  fresh?: string | null;
  /** Shown only once the round is over. */
  answer?: Item;
  onLand?: () => void;
  /** The topic list's smaller picture: the operator and the field, with no radio or bombs. */
  hub?: boolean;
};

/**
 * Each guess is an airstrike. The operator calls it in, the airship drops a bomb, and it lands as far from the target as
 * the guess was off, on the field and on the radar alike. A correct guess is a direct hit; running out ends in a storm.
 */
export function AirstrikeScene({ hints, columns = [], flying = null, fresh = null, answer, onLand, hub = false }: Props) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), prize = useRef<HTMLDivElement>(null);
  const landed = flying ? hints.filter((h) => h.item.id !== flying) : hints;
  const last = landed[landed.length - 1];
  const won = landed.some((h) => h.correct), over = isOver(landed), lost = over && !won;
  const best = landed.reduce((m, h) => Math.max(m, h.closeness), 0);
  const shots = useMemo(() => hints.map((h) => ({ id: h.item.id, closeness: h.closeness, correct: h.correct })), [hints]);

  // What the drawing loop reads. It lives in a ref so typing in the guess box never restarts the animation.
  const run = useRef({ shots, strike: null as { id: string; t0: number } | null, shipFrom: 40, end: "" as End, endAt: 0 });
  const key = shots.map((s) => s.id).join("|");

  useEffect(() => {
    const r = run.current, now = performance.now();
    const before = r.shots[r.shots.length - 1];
    if (flying && r.strike?.id !== flying) {
      r.shipFrom = before && before.id !== flying ? spot(before, r.shots.length - 1).x : shots.length > 1 ? spot(shots[shots.length - 2]!, shots.length - 2).x : 40;
      r.strike = { id: flying, t0: now };
    }
    r.shots = shots;
    if (r.strike && shots[shots.length - 1]?.id !== r.strike.id) r.strike = null;
    // Landed, perhaps early because the player tapped to skip: go straight to the blast.
    if (!flying && r.strike) r.strike.t0 = Math.min(r.strike.t0, now - STRIKE.hit);
    const end: End = won ? "win" : lost ? "loss" : "";
    if (end !== r.end) {
      r.end = end;
      r.endAt = end === "loss" && r.strike ? r.strike.t0 + STRIKE.end : now;
    }

    const c = canvas.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const still = reduced();
    const draw = (t: number) => {
      if (r.strike && t - r.strike.t0 >= STRIKE.end) r.strike = null;
      const e = r.end ? Math.max(0, t - r.endAt) : 0;
      const ending = r.end === "loss" && t < r.endAt ? "" : r.end;
      const at = drawScene(ctx, still ? 1000 : t, {
        shots: r.shots, strike: r.strike && { n: r.shots.length - 1, t: t - r.strike.t0 }, shipFrom: r.shipFrom, end: ending, e: still ? SETTLED : e, still,
      });
      const el = prize.current;
      if (el) {
        el.style.visibility = at ? "visible" : "hidden";
        if (at) { el.style.left = pct(at.x, SCENE.w); el.style.top = pct(at.y, SCENE.h); }
      }
      return !still && !(r.end && e > SETTLED);
    };
    let raf = 0, prev = 0, seen = true;
    const loop = (t: number) => {
      if (t - prev < 48) { raf = requestAnimationFrame(loop); return; }
      prev = t;
      if (draw(t) && seen) raf = requestAnimationFrame(loop);
    };
    if (!draw(now)) return;
    raf = requestAnimationFrame(loop);
    // Nothing to draw while the scene is scrolled away.
    const io = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      seen = !!entry?.isIntersecting;
      if (seen) raf = requestAnimationFrame(loop);
    });
    io.observe(c);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
    // `key` stands in for `shots`, which is a new array on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, flying, won, lost]);

  // The landing runs on a timer, not on the drawing, so a hidden or scrolled-away scene still gives its result.
  const land = useRef(onLand);
  useEffect(() => { land.current = onLand; });
  useEffect(() => {
    if (!flying) return;
    const el = box.current;
    if (el && window.matchMedia("(pointer: coarse)").matches) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const timer = setTimeout(() => land.current?.(), STRIKE.hit);
    return () => clearTimeout(timer);
  }, [flying]);

  const lastSpot = last && !last.correct ? spot(last, landed.length - 1) : null;
  const called = flying ? hints.find((h) => h.item.id === flying) : last;
  const said = landed.length
    ? `${landed.length} of ${MAX_GUESSES} guesses used, closest ${best} percent${won ? ", direct hit" : ""}`
    : "no guesses yet";

  return (
    <figure className={`pn-strike ${hub ? "hub" : ""} ${won ? "won" : lost ? "lost" : ""}`}>
      <div ref={box} className="pn-scene" role="img" aria-label={`A radio operator with a radar calls in an airship: ${said}`} onClick={flying ? onLand : undefined}>
        <canvas ref={canvas} width={SCENE.w} height={SCENE.h} />
        {landed.map((h, n) => {
          const s = spot(h, n), isNew = h.item.id === fresh;
          return (
            <div key={h.item.id} className={`pn-blip ${heatOf(h)} ${isNew ? "new" : ""}`} style={{ left: pct(s.bx, SCENE.w), top: pct(s.by, SCENE.h), zIndex: h.correct ? 30 : 10 + (isNew ? 15 : n) }}>
              <CharacterAvatar name={h.item.name} query={h.item.q} size={34} />
              {!h.correct && <i>{n + 1}</i>}
            </div>
          );
        })}
        {lastSpot && <p key={last!.item.id} className={`pn-gap ${heatOf(last!)} ${last!.item.id === fresh ? "new" : ""}`} style={{ left: pct(Math.max(30, Math.min(SCENE.w - 30, (lastSpot.x + SCENE.target) / 2)), SCENE.w) }}>{100 - last!.closeness}% off</p>}
        {over && answer && <div ref={prize} className="pn-prize" style={{ visibility: "hidden" }}><CharacterAvatar name={answer.name} query={answer.q} size={64} /></div>}
      </div>
      {!hub && (
        <>
          <dl className="pn-radio" aria-live="polite">
            <dt>You</dt><dd>{called ? `${called.item.name}. Drop it!` : "Pick a target."}</dd>
            <dt>Ship</dt><dd>{flying ? "On the way." : lost && answer ? `Out of bombs. It was ${answer.name}.` : last ? report(last, columns) : `${MAX_GUESSES} bombs aboard.`}</dd>
          </dl>
          <div className="pn-rack" aria-hidden>
            <ol>{Array.from({ length: MAX_GUESSES }, (_, i) => <li key={i} className={i < hints.length ? "used" : ""} />)}</ol>
            <p>{won ? <>Found in <b>{landed.length}</b></> : landed.length ? <>Closest <b>{best}%</b></> : "Radar up"}</p>
          </div>
        </>
      )}
    </figure>
  );
}
