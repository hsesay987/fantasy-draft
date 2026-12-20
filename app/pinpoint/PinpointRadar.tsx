"use client";

import { useEffect, useRef } from "react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { MAX_GUESSES, type Hint } from "./engine";

const SIZE = 144, MID = SIZE / 2, R = 68;
/** 4×4 ordered dither, so the glow fades in hard pixels instead of a smooth blur. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SHADES = [[4, 18, 16], [7, 36, 30], [11, 62, 48], [22, 108, 78], [61, 220, 151]] as const;
type Heat = "hot" | "warm" | "cold";
const heatOf = (h: Hint): Heat => (h.correct || h.closeness >= 80 ? "hot" : h.closeness >= 50 ? "warm" : "cold");

/** Every pixel's resting shade and its angle, worked out once. */
function scope() {
  const base = new Float32Array(SIZE * SIZE).fill(-1), angle = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = x - MID + 0.5, dy = y - MID + 0.5, r = Math.hypot(dx, dy), i = y * SIZE + x;
    if (r > R) continue;
    angle[i] = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    const ring = [0.25, 0.5, 0.75, 0.985].some((f) => Math.abs(r - R * f) < 0.55);
    const axis = (Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6) && (x + y) % 4 < 2;
    const tick = r > R - 5 && Math.abs(((angle[i]! * 12) / Math.PI) % 1 - 0.5) > 0.47;
    base[i] = ring || tick ? 2 : axis ? 1.6 : 0.2 + 0.9 * (1 - r / R);
  }
  return { base, angle };
}

/**
 * A radar screen with the hidden pick at the centre. Each guess is a face on the screen, further out the further off
 * it is, framed by how warm it is. The newest flies in from the rim; a correct guess locks on in the middle.
 */
export function PinpointRadar({ hints, fresh, won }: { hints: Hint[]; fresh: string | null; won: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const best = hints.reduce((m, h) => Math.max(m, h.closeness), 0);

  useEffect(() => {
    const c = canvas.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const { base, angle } = scope(), img = ctx.createImageData(SIZE, SIZE);
    const still = won || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (sweep: number | null) => {
      for (let i = 0; i < base.length; i++) {
        const b = base[i]!;
        if (b < 0) continue;
        const behind = sweep === null ? 9 : (sweep - angle[i]! + Math.PI * 2) % (Math.PI * 2);
        const v = b + (behind < 1.3 ? (1 - behind / 1.3) * 2.2 : 0), x = i % SIZE, y = (i / SIZE) | 0;
        const s = SHADES[Math.min(4, Math.floor(v + BAYER[(y % 4) * 4 + (x % 4)]! / 16))]!;
        img.data.set([s[0], s[1], s[2], 255], i * 4);
      }
      ctx.putImageData(img, 0, 0);
    };
    draw(null);
    if (still) return;
    let raf = 0, last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 80) return;
      last = now;
      draw(((now / 3600) % 1) * Math.PI * 2);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [won]);

  return (
    <figure className={`pn-radar ${won ? "won" : ""}`} role="img" aria-label={hints.length ? `Radar: ${hints.length} of ${MAX_GUESSES} guesses used, closest ${best} percent${won ? ", found" : ""}` : "Radar: no guesses yet"}>
      <div className="pn-scope" aria-hidden>
        <canvas ref={canvas} width={SIZE} height={SIZE} />
        {hints.map((h, n) => {
          // A golden-angle step keeps eight faces apart whatever their distance.
          const a = -Math.PI / 2 + n * 2.39996, d = h.correct ? 0 : 11 + (Math.min(100, 100 - h.closeness) / 100) * 31;
          const isNew = h.item.id === fresh;
          return (
            <div key={h.item.id} className={`pn-blip ${heatOf(h)} ${h.correct ? "hit" : ""} ${isNew ? "new" : ""}`}
              style={{ left: `${50 + Math.cos(a) * d}%`, top: `${50 + Math.sin(a) * d}%`, zIndex: h.correct ? 30 : 10 + (isNew ? 15 : n), "--dx": `${Math.cos(a) * 120}px`, "--dy": `${Math.sin(a) * 120}px` } as React.CSSProperties}>
              <CharacterAvatar name={h.item.name} query={h.item.q} size={h.correct ? 72 : 38} />
              {!h.correct && <i>{n + 1}</i>}
            </div>
          );
        })}
        <svg className="pn-cross" viewBox="0 0 48 48" shapeRendering="crispEdges">
          <path d="M4 16V4h12M32 4h12v12M44 32v12H32M16 44H4V32" fill="none" stroke="currentColor" strokeWidth="4" />
          {!won && <rect x="21" y="21" width="6" height="6" fill="currentColor" />}
        </svg>
      </div>
      <div className="pn-readout" aria-hidden>
        <ol>{Array.from({ length: MAX_GUESSES }, (_, i) => <li key={i} className={hints[i] ? heatOf(hints[i]!) : i === hints.length && !won ? "next" : ""} />)}</ol>
        <p>{won ? "Locked on" : hints.length ? <>Closest <b>{best}%</b></> : "Scanning…"}</p>
      </div>
    </figure>
  );
}
