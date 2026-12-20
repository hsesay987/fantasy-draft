import { CharacterAvatar } from "../components/CharacterAvatar";
import { photoOf } from "./photos";

/** The name's promise, and how many stars the sky has. A longer chain still counts; it just runs past them. */
export const DEGREES = 6;
const A = [50, 54] as const, B = [270, 54] as const;
/** Six stars on an arc that passes over both portraits, so none hides behind a face on a small phone. */
const STARS = [[74, 30], [108, 19], [142, 13], [178, 13], [212, 19], [246, 30]] as const;
const FAR = Array.from({ length: 46 }, (_, i) => [(i * 71 + 13) % 318, (i * i * 7 + i * 29) % 108, i % 9 === 0 ? 2 : 1] as const);
/** Rooftops: left, width, height. */
const CITY = [[0, 26, 16], [26, 18, 28], [44, 30, 12], [74, 14, 34], [88, 26, 20], [114, 20, 10], [134, 12, 24], [146, 30, 14], [176, 16, 30], [192, 24, 18], [216, 14, 38], [230, 28, 14], [258, 18, 26], [276, 44, 16]] as const;
const line = (p: readonly (readonly [number, number])[]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");

/**
 * The two players under a night sky with six stars between them. Each link lights the next star, and the link that
 * finishes the chain runs on to the other player.
 */
export function DegreeSky({ from, to, links, best, state }: { from: string; to: string; links: number; best: number; state: "open" | "won" | "lost" }) {
  const lit = Math.min(links, DEGREES), past = links - lit;
  const path = [A, ...STARS.slice(0, lit), ...(state === "won" ? [B] : [])];
  const said = `${links} of ${DEGREES} links used, from ${from} to ${to}.${state === "won" ? " Joined up." : state === "lost" ? ` It can be done in ${best}.` : ""}`;
  return (
    <figure className={`sd-sky ${state}`} role="img" aria-label={said}>
      <svg viewBox="0 0 320 160" shapeRendering="crispEdges" aria-hidden>
        <rect width="320" height="160" fill="#081726" />
        <rect y="52" width="320" height="44" fill="#0b2033" /><rect y="96" width="320" height="64" fill="#10304a" />
        {FAR.map(([x, y, s], i) => <rect key={i} x={x} y={y} width={s} height={s} fill={i % 4 ? "#4d7f9c" : "#bfe9ff"} className={i % 5 === 0 ? "tw" : ""} style={{ animationDelay: `${(i % 7) * -0.5}s` }} />)}
        {CITY.map(([x, w, h], i) => (
          <g key={x}>
            <rect x={x} y={160 - h} width={w} height={h} fill={i % 2 ? "#050f1a" : "#071521"} />
            {Array.from({ length: Math.floor(h / 8) }, (_, k) => <rect key={k} x={x + 4 + ((i + k) * 5) % Math.max(4, w - 8)} y={160 - h + 4 + k * 8} width="2" height="3" fill={(i + k) % 3 ? "#1c4058" : "#ffb35c"} />)}
          </g>
        ))}
        <path d={line([A, ...STARS, B])} fill="none" stroke="#3c6d8a" strokeWidth="2" strokeDasharray="2 5" />
        {path.length > 1 && <path key={path.length} className="run" d={line(path)} fill="none" stroke="#ff9a3d" strokeWidth="3" pathLength={1} />}
        {STARS.map(([x, y], i) => {
          const on = i < lit, now = on && i === lit - 1 && state === "open";
          return (
            <g key={i} className={now ? "star now" : "star"} style={{ transformOrigin: `${x}px ${y}px` }}>
              {on && <rect x={x - 8} y={y - 8} width="16" height="16" fill="#ffd23f" opacity=".16" />}
              <rect x={x - 6} y={y - 2} width="12" height="4" fill={on ? "#ffd23f" : "#28526c"} /><rect x={x - 2} y={y - 6} width="4" height="12" fill={on ? "#ffd23f" : "#28526c"} />
              <rect x={x - 3} y={y - 3} width="6" height="6" fill={on ? "#fff6d0" : "#3c6d8a"} />
            </g>
          );
        })}
      </svg>
      <div className="face a" aria-hidden><CharacterAvatar key={from} name={from} query={photoOf(from)} size={64} /><b>{from}</b></div>
      <div className="face b" aria-hidden><CharacterAvatar key={to} name={to} query={photoOf(to)} size={64} /><b>{to}</b></div>
      <p className="count" aria-hidden><b>{links}</b><span>{past ? `${past} past six` : `of ${DEGREES} links`}</span></p>
    </figure>
  );
}
