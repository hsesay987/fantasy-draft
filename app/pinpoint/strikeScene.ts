// Pinpoint's airstrike, drawn pixel by pixel: the night field, the airship, the operator and the radar box. The page
// draws the faces on the radar and the revealed pick, so they can be real pictures.
import { MAX_GUESSES } from "./engine";
import { SCENE, STRIKE, flagLevel, heatOf, spot, type Heat, type Shot, type Spot } from "./strike";

export type End = "" | "win" | "loss";
export type Point = { x: number; y: number };
export type Scene = {
  /** Every guess so far, with the one in the air last. */
  shots: Shot[];
  /** The guess in the air: its index and the milliseconds since it was called. */
  strike: { n: number; t: number } | null;
  /** Where the ship was when that strike was called. */
  shipFrom: number;
  end: End;
  /** Milliseconds since the ending began. */
  e: number;
  /** Reduced motion: no shake, flash or fireworks. */
  still: boolean;
};
type Mood = "" | "up" | "down";
type Pose = "hold" | "call" | "up" | "palm";

const { w: W, h: H, ground: GY, target: TX, radarX: RX, radarY: RY, radarR: R } = SCENE;
/** The celebration and the ship's escape each stop after this long. */
const PARTY = 20_000,
  GONE = 9_000;
const COL: Record<Heat, string> = { cold: "#ff6b7d", warm: "#f7c548", hot: "#3ddc97" };

/** The canvas being drawn to: set at the top of drawScene, so every helper can stay short. */
let ctx: CanvasRenderingContext2D;
const P = (x: number, y: number, w: number, h: number, c: string) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (v: number) => v * v * (3 - 2 * v);
const rnd = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5;
  return v - Math.floor(v);
};
function ell(cx: number, cy: number, rx: number, ry: number, c: string | ((v: number) => string)) {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(1 - (y * y) / ((ry + 0.3) * (ry + 0.3))));
    P(cx - w, cy + y, w * 2, 1, typeof c === "function" ? c(y / ry) : c);
  }
}
const G: Record<string, string> = {
  0: "111101101101111",
  1: "010110010010111",
  2: "111001111100111",
  3: "111001111001111",
  4: "101101111001001",
  5: "111100111001111",
  6: "111100111101111",
  7: "111001001001001",
  8: "111101111101111",
  "?": "111001011000010",
};
Object.assign(G, { D: "110101101101110", I: "111010010010111", R: "110101110101101", E: "111100110100111", C: "111100100100111", T: "111010010010010", H: "101101111101101" });
const glyph = (ch: string | number, x: number, y: number, c: string, s = 1) => [...G[ch]].forEach((b, i) => b === "1" && P(x + (i % 3) * s, y + ((i / 3) | 0) * s, s, s, c));
const NIGHT = ["#071a1c", "#0a2526", "#0f3532", "#17483f"],
  DAWN = ["#27406a", "#7a5680", "#d97f62", "#f9c56a"],
  STORM = ["#10161c", "#161f27", "#1d2932", "#26353c"];
const mix = (a: string, b: string, k: number) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
function sky(now: number, end: End, e: number) {
  const k = end ? Math.round(cl(e / 2200) * 6) / 6 : 0,
    S = NIGHT.map((c, i) => mix(c, end === "win" ? DAWN[i] : STORM[i], k));
  [
    [0, 40],
    [40, 34],
    [74, 30],
    [104, 32],
  ].forEach(([y, h], i) => P(0, y, W, h, S[i]));
  for (let y = 38; y < 106; y += 34) for (let x = 0; x < W; x += 4) P(x + ((y / 34) & 1) * 2, y - 1, 2, 2, S[y < 40 ? 1 : y < 80 ? 2 : 3]);
  if (k < 0.6) for (let i = 0; i < 34; i++) if (((now / 700 + i * 3) | 0) % 9) P((i * 71 + 13) % 198, (i * i * 7 + i * 29) % 92, 1, 1, i % 5 ? "#4d8f80" : "#d4fff0");
  if (end !== "win" || k < 0.5) {
    ell(172, 24, 9, 9, "#dcefd0");
    ell(176, 21, 8, 8, S[0]);
  }
  if (end === "win") {
    const y = Math.round(150 - cl(e / 2600) * 42);
    ell(TX, y, 30, 30, mix(S[3], "#fff0b0", 0.45));
    ell(TX, y, 25, 25, "#ffe08a");
  }
  if (end === "loss" && k > 0.3) {
    ell(172, 24, 16, 8, "#33424a");
    for (const [x, y, w] of [
      [30, 12, 30],
      [78, 20, 36],
      [128, 10, 30],
      [168, 22, 32],
    ]) {
      ell(x, y, w, 8, "#33424a");
      ell(x - 6, y - 4, w - 10, 6, "#43545d");
    }
  }
  for (let x = 0; x < W; x += 2) {
    const h = 14 + 6 * Math.sin(x / 17) + 5 * Math.sin(x / 7.3 + 2);
    P(x, GY - h, 2, h, "#0c2c28");
  }
  for (let x = 0; x < W; x += 14) {
    const h = 7 + rnd(x) * 9;
    P(x + 4, GY - h, 2, h, "#071d1a");
    for (let k = 0; k < h - 2; k += 3) P(x + 5 - k / 2 - 1, GY - h + k, k + 2, 2, "#071d1a");
  }
}
function ground() {
  P(0, GY, W, 30, "#24402c");
  P(0, GY, W, 2, "#4f8350");
  P(0, GY + 7, W, 23, "#182c21");
  for (let i = 0; i < 90; i++) P(rnd(i) * W, GY + 3 + rnd(i + 200) * 24, 2, 1, i % 3 ? "#12231a" : "#31563a");
}
function target(now: number, burst: boolean, near: boolean) {
  if (burst) return;
  const j = near && now % 80 < 40 ? 1 : 0;
  for (let k = 0; k < 3; k++) P(TX - 18 + k * 3, GY + 1 + k, 36 - k * 6, 1, k % 2 ? "#eafff5" : "#ff6b7d");
  const x = TX - 11 + j,
    y = GY - 18;
  P(x - 1, y - 1, 24, 20, "#020807");
  P(x, y, 22, 18, "#9a6a35");
  P(x, y, 22, 3, "#c8914e");
  P(x, y + 14, 22, 4, "#6e471f");
  P(x, y, 3, 18, "#c8914e");
  P(x + 19, y, 3, 18, "#6e471f");
  glyph("?", x + 7, y + 4, "#fff2c9", 3);
  if (now % 900 < 450) {
    P(TX + j - 1, y - 5, 3, 4, "#ff6b7d");
    P(TX + j - 3, y - 4, 7, 1, "#ff6b7d66");
  }
}
function crater(s: Spot, heat: Heat, n: number, level: number, now: number) {
  const c = COL[heat],
    top = GY - 13 - level * 9;
  ell(s.x, GY + 3, 9, 3, "#0a1510");
  P(s.x - 10, GY + 1, 4, 2, "#5d4327");
  P(s.x + 6, GY + 1, 4, 2, "#5d4327");
  for (let i = 0; i < 4; i++) if (((now / 200 + i) | 0) % 3) P(s.x - 6 + i * 4, GY + 3 + (i % 2), 2, 1, c);
  for (let i = 0; i < 3; i++) {
    const k = (now / 1600 + i / 3 + n * 0.21) % 1;
    P(s.x - 1 + Math.sin(k * 7 + n) * 3, GY - k * 20, 3 - k * 2, 2, `rgba(150,175,165,${0.45 * (1 - k)})`);
  }
  P(s.x - 1, top, 1, GY + 2 - top, "#dfeee6");
  P(s.x, top, 9, 8, c);
  glyph(n + 1, s.x + 3, top + 1, "#04110c");
}
function airship(x: number, y: number, now: number, dir: number, open: boolean, left: number) {
  const f = (v: number) => (dir > 0 ? v : -v),
    B = (dx: number, dy: number, w: number, h: number, c: string) => P(dir > 0 ? x + dx : x - dx - w, y + dy, w, h, c);
  [
    [-31, -10],
    [-31, 5],
  ].forEach(([dx, dy]) => {
    B(dx, dy, 11, 6, "#020807");
    B(dx + 1, dy + 1, 10, 4, "#a8443f");
  });
  B(-33, -2, 9, 4, "#c95a50");
  ell(x, y, 29, 11, "#020807");
  ell(x, y, 28, 10, (v) => (v < -0.55 ? "#e8dfb8" : v < -0.1 ? "#c9b987" : v < 0.45 ? "#9c8a5d" : "#6b5d42"));
  for (const k of [-17, -6, 6, 17]) {
    const h = Math.round(9 * Math.sqrt(1 - (k * k) / 900));
    P(x + k, y - h, 1, h * 2, "#5c4f3a66");
  }
  B(-2, -5, 12, 9, "#12302a");
  glyph(Math.min(8, left), x + f(4) - 1, y - 3, "#3ddc97");
  B(27, -1, 3, 3, "#c95a50");
  P(x - 9, y + 10, 18, 7, "#020807");
  P(x - 8, y + 11, 16, 5, "#2c4a44");
  for (let i = 0; i < 3; i++) P(x - 6 + i * 5, y + 12, 3, 2, "#f7c548");
  const pr = ((now / 60) | 0) % 2;
  B(-13, 12, 4, 3, "#2c4a44");
  B(-15, pr ? 9 : 12, 1, pr ? 9 : 3, "#dfeee6");
  if (open) {
    P(x - 5, y + 17, 2, 3, "#8fb5aa");
    P(x + 3, y + 17, 2, 3, "#8fb5aa");
  }
  if (now % 1000 < 120) P(x + f(20), y + 7, 2, 2, "#ff6b7d");
}
function bomb(x: number, y: number) {
  P(x - 3, y - 8, 7, 3, "#020807");
  P(x - 2, y - 7, 5, 2, "#c95a50");
  P(x - 3, y - 5, 7, 9, "#020807");
  P(x - 2, y - 5, 5, 8, "#39464a");
  P(x - 2, y - 5, 1, 7, "#8aa0a3");
  P(x - 1, y + 3, 3, 2, "#f7c548");
}
function blast(x: number, k: number, win: boolean) {
  const big = win ? 1.5 : 1;
  if (k >= 1) return;
  const r = (8 + 24 * Math.sqrt(k)) * big,
    y = GY - r * 0.45 - k * 12;
  for (let i = 0; i < (win ? 30 : 18); i++) {
    const a = -Math.PI * rnd(i + 3),
      v = (18 + rnd(i) * 34) * big;
    P(x + Math.cos(a) * v * k * 1.5, GY + Math.sin(a) * v * k * 2 + 55 * k * k, 2, 2, i % 3 ? "#6b4a2a" : "#f7c548");
  }
  const lay: [string, number][] =
    k < 0.45
      ? [
          ["#8a3327", 1],
          ["#f08a3c", 0.8],
          ["#f7c548", 0.58],
          ["#fffbe0", 0.32],
        ]
      : k < 0.72
        ? [
            ["#41524c", 1],
            ["#8a4a33", 0.68],
            ["#f08a3c", 0.36],
          ]
        : [
            ["#2d3f39", 1],
            ["#41524c", 0.6],
          ];
  lay.forEach(([c, m]) => {
    if (k < 0.9) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + 0.4;
        ell(Math.round(x + Math.cos(a) * r * 0.45), Math.round(y + Math.sin(a) * r * 0.35), Math.max(1, Math.round(r * 0.55 * m)), Math.max(1, Math.round(r * 0.5 * m)), c);
      }
    }
  });
}
/** Nobody hit it, so it climbs out, stands on its crate and dances. */
function taunt(e: number): Point | null {
  const k = cl((e - 900) / 500);
  if (e < 900) return null;
  const b = e > 1400 ? Math.round(Math.abs(Math.sin(e / 150)) * 5) : 0,
    sw = e > 1400 ? Math.round(Math.sin(e / 150) * 4) : 0,
    y = Math.round(GY - 22 - k * 18 - b),
    x = TX + sw;
  if (k === 1) {
    [
      [-5, -1],
      [5, 1],
    ].forEach(([d, f]) => {
      P(x + d - 1, y + 12, 3, GY - 18 - (y + 12) - (f * sw > 0 ? 2 : 0), "#020807");
      P(x + d - 1, GY - 20 - (f * sw > 0 ? 2 : 0), 5, 2, "#020807");
    });
    const up = sw > 0;
    P(x - 20, y - (up ? 8 : -2), 8, 3, "#020807");
    P(x + 13, y - (up ? -2 : 8), 8, 3, "#020807");
    P(x - 21, y - (up ? 10 : -2), 4, 4, "#fff");
    P(x + 18, y - (up ? -2 : 10), 4, 4, "#fff");
  }
  return { x, y };
}
function firework(n: number, e: number) {
  const t = (e - 700 - n * 520) % 2600;
  if (e < 700 + n * 520) return;
  const x = [28, 172, 60, 146, 102][n],
    top = [44, 38, 74, 70, 20][n],
    c = ["#f7c548", "#3ddc97", "#ff6b7d", "#58d6ff", "#ffffff"][n];
  if (t < 450) {
    const y = GY - ((GY - top) * t) / 450;
    P(x, y, 2, 5, "#fff2c9");
    P(x, y + 5, 2, 3, "#f08a3c");
    return;
  }
  const k = (t - 450) / 900;
  if (k > 1) return;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2,
      r = 24 * Math.sqrt(k) * (i % 2 ? 1 : 0.6);
    if (k < 0.7 || i % 3) P(x + Math.cos(a) * r, top + Math.sin(a) * r + k * k * 12, k < 0.6 ? 3 : 2, k < 0.6 ? 3 : 2, k < 0.2 ? "#fff" : c);
  }
}
function banner(x: number, y: number, now: number) {
  const t = "DIRECT HIT",
    w = t.length * 8 + 6;
  for (let i = 0; i < w; i += 2) {
    const o = Math.round(Math.sin(now / 160 + i / 9) * 1.5);
    P(x - w + i, y - 8 + o, 2, 17, "#020807");
    P(x - w + i, y - 7 + o, 2, 15, "#fff2c9");
  }
  [...t].forEach((c, i) => c !== " " && glyph(c, x - w + 5 + i * 8, y - 5 + Math.round(Math.sin(now / 160 + (i * 8 + 6) / 9) * 1.5), "#a83b46", 2));
  P(x, y, 14, 1, "#020807");
}
function prize(k: number, now: number): Point {
  const y = GY - 16 - Math.min(1, k * 1.6) * 26 + Math.sin(now / 300) * 1.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + now / 1800;
    for (let r = 18; r < 27; r += 3) P(TX + Math.cos(a) * r, y + Math.sin(a) * r, 2, 2, "#f7c548");
  }
  return { x: TX, y: Math.round(y) };
}
const sh = ["#04120f", "#07241e", "#0b3e30", "#166c4e", "#3ddc97"],
  BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function snow(now: number) {
  const q = (now / 90) | 0;
  for (let y = -R; y <= R; y += 2)
    for (let x = -R; x <= R; x += 2)
      if (x * x + y * y < (R - 1) * (R - 1)) {
        const v = rnd(x * 3.1 + y * 7.7 + q);
        if (v > 0.45) P(RX + x, RY + y, 2, 2, v > 0.86 ? "#a9c8be" : v > 0.7 ? "#51655f" : "#1b2c28");
      }
  const w = RY - R + ((now / 25) % (R * 2));
  P(RX - 20, w, 40, 2, "#51655f");
  for (let i = -11; i <= 11; i++) {
    P(RX + i - 2, RY + i - 2, 5, 5, "#020807");
    P(RX + i - 2, RY - i - 2, 5, 5, "#020807");
  }
  for (let i = -10; i <= 10; i++) {
    P(RX + i - 1, RY + i - 1, 3, 3, "#ff6b7d");
    P(RX + i - 1, RY - i - 1, 3, 3, "#ff6b7d");
  }
}
function radar(now: number, t: number, aim: Spot | null, latest: (Spot & { heat: Heat }) | null, shipFrom: number, lit: End, e: number) {
  P(90, 166, 108, 96, "#020807");
  P(92, 168, 104, 92, "#3a5a53");
  P(92, 168, 104, 3, "#6d958c");
  P(92, 256, 104, 4, "#1b2f2b");
  [
    [95, 171],
    [190, 171],
    [95, 252],
    [190, 252],
  ].forEach(([x, y]) => P(x, y, 3, 3, "#16262a"));
  P(183, 154, 2, 14, "#8fb5aa");
  const w = Math.round(8 * Math.abs(Math.cos(now / 500))) + 1;
  P(184 - w, 151, w * 2, 4, "#c9ddd5");
  ell(RX, RY, R + 3, R + 3, "#020807");
  const sw = ((now / 3600) % 1) * Math.PI * 2;
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const r = Math.hypot(x, y);
      if (r > R) continue;
      const a = (sw - Math.atan2(y, x) + Math.PI * 4) % (Math.PI * 2);
      let v = [0.33, 0.66, 0.98].some((f) => Math.abs(r - R * f) < 0.55) ? 2 : (!x || !y) && (x + y) % 4 === 0 ? 1.7 : 0.2 + 0.8 * (1 - r / R);
      if (a < 1.2) v += (1 - a / 1.2) * 2;
      P(RX + x, RY + y, 1, 1, sh[Math.min(4, Math.floor(v + BAY[((y + R) % 4) * 4 + ((x + R) % 4)] / 16))]);
    }
  if (latest) {
    const c = COL[latest.heat],
      L = Math.hypot(latest.bx - RX, latest.by - RY);
    for (let d = 0; d < L; d += 4) P(RX + ((latest.bx - RX) * d) / L, RY + ((latest.by - RY) * d) / L, 2, 1, c);
    if (t >= STRIKE.hit && t < STRIKE.hit + 500) {
      const r = 8 + ((t - STRIKE.hit) / 500) * 10;
      for (let i = 0; i < 24; i++) P(latest.bx + Math.cos(i * 0.262) * r, latest.by + Math.sin(i * 0.262) * r, 1, 1, c);
    }
  }
  if (aim && t < STRIKE.hit) {
    const s = aim,
      k = ease(cl((t - STRIKE.fly) / (STRIKE.drop - STRIKE.fly - 100))),
      px = RX + (shipFrom - TX) * 0.36,
      x = px + (s.bx - px) * k,
      y = RY - 20 + (s.by - RY + 20) * k;
    P(x - 4, y - 1, 8, 3, "#eafff5");
    P(x - 2, y - 2, 4, 5, "#eafff5");
    if (now % 300 < 190) {
      [
        [-7, -7],
        [4, -7],
        [-7, 6],
        [4, 6],
      ].forEach(([a, b]) => P(s.bx + a, s.by + b, 4, 1, "#f7c548"));
      [
        [-7, -7],
        [7, -7],
        [-7, 4],
        [7, 4],
      ].forEach(([a, b]) => P(s.bx + a, s.by + b, 1, 3, "#f7c548"));
    }
  }
  const won = lit === "win";
  if (won)
    for (let n = 0; n < 3; n++) {
      const r = (now / 22 + n * 13) % 39;
      for (let i = 0; i < r * 4; i++) P(RX + Math.cos((i / (r * 4)) * 6.283) * r, RY + Math.sin((i / (r * 4)) * 6.283) * r, 1, 1, "#3ddc97");
    }
  else P(RX - 1, RY - 1, 3, 3, "#f7c548");
  if (lit === "loss" && e > 500) snow(now);
  P(95, 178, 5, 5, aim && t < STRIKE.fly + 300 ? "#3ddc97" : "#16262a");
}
/** A tapering limb: outline first, then flat colour, a lit top edge and a shaded underside. */
function limb(x0: number, y0: number, x1: number, y1: number, a: number, b: number, c: string, d: string, h: string) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)),
    at = (f: (x: number, y: number, r: number) => void) => {
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        f(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k), Math.round(a + (b - a) * k));
      }
    };
  at((x, y, r) => ell(x, y, r + 1, r + 1, "#020807"));
  at((x, y, r) => ell(x, y, r, r, d));
  at((x, y, r) => ell(x, y - 1, r - 1, r - 1, c));
  at((x, y, r) => P(x - 1, y - r + 1, 2, 1, h));
}
const SK = { l: "#f0b98c", m: "#d99a6c", d: "#b57349", x: "#8c5235" },
  CO = { l: "#86a86f", m: "#5f8453", d: "#426140", x: "#2c4330" };
function glove(x: number, y: number, up: boolean) {
  ell(x, y, 6, 6, "#020807");
  ell(x, y, 5, 5, "#33423f");
  P(x - 4, y - 4, 8, 2, "#51655f");
  if (up) {
    for (let i = 0; i < 4; i++) P(x - 5 + i * 3, y - 5, 2, 4, i % 2 ? SK.m : SK.l);
    P(x - 5, y - 1, 10, 1, "#1d2927");
    P(x + 3, y, 3, 3, SK.l);
  } else for (let i = 0; i < 3; i++) P(x + 2, y - 3 + i * 3, 3, 2, SK.l);
}
function head(now: number, talk: boolean, mood: Mood, e: number) {
  const F = [
      [14, 24, 6, 31],
      [25, 29, 7, 31],
      [30, 31, 8, 30],
      [32, 32, 9, 30],
      [33, 33, 10, 29],
      [34, 34, 12, 28],
      [35, 35, 14, 27],
      [36, 36, 16, 25],
    ],
    O = "#020807";
  P(11, 34, 15, 13, O);
  P(12, 34, 13, 13, SK.d);
  P(19, 38, 6, 9, SK.m);
  P(12, 34, 13, 4, SK.x);
  F.forEach(([a, b, x, X]) => P(x - 1, a, X - x + 3, b - a + 1 + (b === 36 ? 1 : 0), O));
  F.forEach(([a, b, x, X]) => {
    P(x, a, X - x + 1, b - a + 1, SK.m);
    P(x, a, 6, b - a + 1, SK.d);
    P(X - 6, a, 5, b - a + 1, SK.l);
    P(X, a, 1, b - a + 1, "#8be0b4");
  });
  for (let y = 29; y < 36; y++) for (let x = 10; x < 29; x++) if ((x + y) % 2 === 0 && y > 30 + (x > 14 ? 1 : 0) && !(y < 35 && x > 17 && x < 28)) P(x, y, 1, 1, "#a96f4c");
  P(13, 27, 4, 1, "#e3a478");
  P(2, 11, 8, 12, O);
  P(3, 11, 7, 11, "#3a2418");
  P(7, 20, 3, 7, "#3a2418");
  [
    [9, 4],
    [12, 6],
    [15, 4],
    [18, 6],
    [21, 4],
    [24, 5],
    [27, 3],
    [29, 2],
  ].forEach(([x, h], i) => {
    P(x, 11, 3, h + 1, "#3a2418");
    P(x, 12, 1, h - 2, i % 2 ? "#7a4d2c" : "#5b3922");
  });
  const shut = mood === "down" || now % 3100 < 110;
  P(13, 18, 7, 2, "#3a2418");
  P(24, 18, 6, 2, "#3a2418");
  if (mood === "down") {
    P(18, 17, 2, 1, "#3a2418");
    P(24, 17, 2, 1, "#3a2418");
  } else {
    P(13, 19, 2, 1, SK.m);
    P(18, 20, 2, 1, "#3a2418");
    P(24, 20, 1, 1, "#3a2418");
  }
  if (shut) {
    P(13, 23, 6, 1, O);
    P(24, 23, 5, 1, O);
  } else {
    [
      [13, 6],
      [24, 5],
    ].forEach(([x, w]) => {
      P(x, 21, w, 1, O);
      P(x, 22, w, 3, "#f7fff9");
      P(x + w - 4, 22, 3, 3, "#2f8f6b");
      P(x + w - 3, 22, 1, 3, O);
      P(x + w - 4, 22, 1, 1, "#fff");
      P(x + 1, 25, w - 2, 1, SK.d);
    });
  }
  P(22, 22, 1, 4, SK.l);
  P(21, 26, 3, 2, SK.l);
  P(21, 28, 4, 1, SK.x);
  P(24, 27, 1, 1, SK.d);
  if (mood === "up") {
    P(17, 31, 11, 4, O);
    P(18, 31, 9, 2, "#fff");
    P(19, 33, 7, 1, "#c45c55");
  } else if (talk && now % 220 < 120) {
    P(19, 31, 7, 3, "#4b1512");
    P(20, 31, 5, 1, "#fff");
  } else if (mood === "down") {
    P(19, 32, 7, 1, "#5d2a1d");
    P(18, 33, 1, 1, "#5d2a1d");
    P(26, 33, 1, 1, "#5d2a1d");
  } else {
    P(18, 32, 7, 1, "#5d2a1d");
    P(25, 31, 2, 1, "#5d2a1d");
    P(20, 34, 4, 1, SK.d);
  }
  [
    [0, 7, 26],
    [1, 3, 29],
    [2, 1, 31],
    [3, -1, 32],
    [4, -3, 32],
    [5, -4, 32],
    [6, -5, 32],
    [7, -5, 32],
    [8, -4, 32],
    [9, -2, 32],
  ].forEach(([y, x, X]) => {
    P(x - 1, y - 1, X - x + 3, 3, O);
  });
  [
    [0, 7, 26],
    [1, 3, 29],
    [2, 1, 31],
    [3, -1, 32],
    [4, -3, 32],
    [5, -4, 32],
    [6, -5, 32],
    [7, -5, 32],
    [8, -4, 32],
    [9, -2, 32],
  ].forEach(([y, x, X]) => {
    P(x, y, X - x + 1, 1, y < 3 ? "#d1525c" : y < 6 ? "#a83b46" : "#7d2833");
  });
  P(1, 10, 32, 3, O);
  P(2, 10, 30, 2, "#33423f");
  P(22, 3, 7, 7, O);
  P(23, 4, 5, 5, "#f7c548");
  P(24, 5, 3, 2, "#fff2c9");
  P(25, 7, 1, 2, "#9b6a14");
  P(7, -2, 3, 22, O);
  P(8, -1, 1, 20, "#8fb5aa");
  P(3, 17, 10, 13, O);
  P(4, 18, 8, 11, "#51655f");
  P(5, 19, 6, 9, "#22302d");
  P(7, 22, 2, 3, talk ? "#3ddc97" : "#ff6b7d");
  P(4, 18, 8, 1, "#a9c8be");
  P(9, 29, 2, 3, O);
  P(11, 31, 2, 3, O);
  P(13, 33, 4, 1, O);
  P(16, 32, 3, 3, O);
  P(17, 33, 1, 1, talk ? "#3ddc97" : "#8fb5aa");
  if (mood === "up" && e > 1300) {
    const y = Math.min(20, (-14 + (e - 1300) / 9) | 0);
    P(10, y, 22, 2, O);
    P(12, y, 9, 6, O);
    P(23, y, 8, 6, O);
    P(13, y + 1, 7, 3, "#14463a");
    P(24, y + 1, 6, 3, "#14463a");
    P(14, y + 1, 2, 1, "#baffdf");
    P(25, y + 1, 2, 1, "#baffdf");
    if (e > 1750 && e % 1900 < 260) {
      const s = e % 1900 < 130 ? 3 : 2;
      P(29 - s, y + 1, s * 2 + 1, 1, "#fff");
      P(29, y + 1 - s, 1, s * 2 + 1, "#fff");
    }
  }
}
function man(now: number, pose: [Pose, Pose], k: number, talk: boolean, mood: Mood, e: number) {
  const br = Math.round(Math.sin(now / 650) * 0.7),
    hop = mood === "up" ? -Math.round(Math.abs(Math.sin(e / 190)) * 4) : 0,
    O = "#020807";
  P(0, 252, 92, 14, "#0a1712");
  for (let x = 0; x < 92; x += 4) P(x, 250 - rnd(x) * 6, 2, 8, x % 8 ? "#163026" : "#1f4233");
  ctx.save();
  ctx.translate(0, hop + (mood === "down" ? Math.min(4, (e / 250) | 0) : 0));
  limb(62, 224, 78, 236, 7, 6, CO.m, CO.d, CO.l);
  limb(79, 235, 90, 222, 5, 4, SK.m, SK.d, SK.l);
  const T = [
    [209, 30, 52],
    [210, 25, 58],
    [211, 21, 62],
    [212, 18, 65],
    [213, 16, 67],
    [215, 15, 69],
    [218, 14, 70],
    [230, 15, 69],
    [238, 17, 67],
    [246, 19, 65],
    [270, 20, 64],
  ];
  for (let i = 0; i < T.length - 1; i++) P(T[i][1] - 1, T[i][0] - 1, T[i][2] - T[i][1] + 3, T[i + 1][0] - T[i][0] + 2, O);
  for (let i = 0; i < T.length - 1; i++) {
    const [y, x, X] = T[i],
      h = T[i + 1][0] - y;
    P(x, y, X - x + 1, h, CO.m);
    P(x, y, 8, h, CO.d);
    P(X - 7, y, 6, h, CO.l);
  }
  P(26, 210, 30, 1, CO.l);
  P(27, 208, 8, 16, O);
  P(50, 208, 8, 16, O);
  P(28, 209, 6, 13, CO.l);
  P(51, 209, 6, 13, CO.l);
  P(34, 209, 17, 17, "#1d2b25");
  P(36, 209, 13, 15, "#2f463a");
  P(39, 212, 1, 9, "#b9c7c0");
  P(46, 212, 1, 9, "#b9c7c0");
  P(40, 221, 6, 1, "#b9c7c0");
  P(41, 222, 4, 6, "#dfeee6");
  P(42, 224, 2, 2, "#8fa39a");
  P(20, 228, 44, 18, O);
  P(21, 229, 42, 16, "#39503d");
  P(21, 229, 42, 2, "#587553");
  [23, 37, 51].forEach((x) => {
    P(x, 233, 11, 11, O);
    P(x + 1, 234, 9, 9, "#4d6a4b");
    P(x + 1, 234, 9, 3, "#6b8b63");
    P(x + 4, 236, 3, 2, "#f7c548");
  });
  P(20, 212, 4, 17, "#2c3f30");
  P(61, 212, 4, 17, "#2c3f30");
  ctx.save();
  ctx.translate(22 + (mood === "down" && e < 1300 ? Math.round(Math.sin(e / 110) * 2) : 0), 163 + br + (mood === "down" ? 2 : 0));
  head(now, talk, mood, e);
  ctx.restore();
  const pump = mood === "up" ? Math.round(Math.sin(e / 190) * 3) : 0,
    A = { hold: [22, 246, 88, 248], call: [7, 232, 26, 188 + br], up: [5, 212, 12, 180 + pump], palm: [14, 236, 44, 184 + br] },
    a = A[pose[0]],
    b = A[pose[1]],
    q = a.map((v, i) => v + ((b[i] - v) * Math.round(k * 5)) / 5);
  const mx = q[0] + (q[2] - q[0]) * 0.22,
    my = q[1] + (q[3] - q[1]) * 0.22;
  limb(20, 221, q[0], q[1], 9, 7, CO.m, CO.d, CO.l);
  limb(q[0], q[1], q[2], q[3], 6, 4, SK.m, SK.d, SK.l);
  limb(q[0], q[1], mx, my, 7, 7, CO.l, CO.m, "#a9c796");
  glove(Math.round(q[2]), Math.round(q[3]), pose[1] === "up" && k > 0.5);
  ctx.restore();
  glove(89, 220, false);
}

/** Draws one frame. Returns where the revealed pick's picture goes, or null while it is hidden. */
export function drawScene(c: CanvasRenderingContext2D, now: number, scene: Scene): Point | null {
  ctx = c;
  const { shots, strike, shipFrom, end, e, still } = scene;
  const landed = strike ? shots.slice(0, strike.n) : shots,
    n = landed.length;
  const t = strike?.t ?? 0,
    cur = strike ? shots[strike.n]! : null,
    s = cur && spot(cur, n),
    hitT = cur ? t - STRIKE.hit : -1;
  const lastSpot = n ? spot(landed[n - 1]!, n - 1) : null;
  const won = end === "win",
    lost = end === "loss";
  const shipX = s ? shipFrom + (s.x - shipFrom) * ease(cl((t - STRIKE.fly) / (STRIKE.drop - STRIKE.fly - 100))) : (lastSpot?.x ?? 40);
  const dir = s && s.x < shipFrom ? -1 : 1;
  let at: Point | null = null;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (hitT >= 0 && hitT < 420 && !still) {
    const a = (1 - hitT / 420) * (cur!.correct ? 5 : 3);
    ctx.translate(Math.round(Math.sin(now / 18) * a), Math.round(Math.cos(now / 23) * a));
  }
  sky(now, end, e);
  ground();
  shots.forEach((g, i) => {
    if (!g.correct && (i < n || hitT > 250)) crater(spot(g, i), heatOf(g), i, flagLevel(shots, i), now);
  });
  target(now, won, hitT >= 0 && hitT < 600 && cur!.closeness >= 50);

  if (won && !still && e < PARTY) for (let i = 0; i < 5; i++) firework(i, e);
  if (lost) at = taunt(e);
  let ax = shipX,
    ay = 30 + Math.sin(now / 700) * 2,
    ad = dir;
  if (won && e > 1100) {
    ax = still ? 150 : ((shipX + (e - 1100) * 0.045 + 130) % 360) - 130;
    ad = 1;
    banner(Math.round(ax - 40), Math.round(ay), now);
  }
  if (lost) {
    ad = shipX < TX ? -1 : 1;
    ax = shipX + ad * e * 0.022;
    ay += e * 0.011 + Math.sin(e / 120) * 1.5;
    if (e < GONE)
      for (let i = 0; i < 7; i++) {
        const k = (e / 900 + i / 7) % 1;
        ell(Math.round(ax - ad * (20 + k * 26)), Math.round(ay - 4 - k * 20), 2 + Math.round(k * 5), 2 + Math.round(k * 4), k < 0.5 ? "#0b1216" : "#3b4a50");
      }
  }
  if (!lost || e < GONE) {
    airship(Math.round(ax), Math.round(ay), now, ad, !!cur && t > STRIKE.drop - 250 && t < STRIKE.drop + 350, MAX_GUESSES - n - (cur && t > STRIKE.drop ? 1 : 0));
    if (lost && e > 400) {
      const x = Math.round(ax),
        y = Math.round(ay) + 17;
      P(x, y, 1, 14, "#dfeee6");
      for (let q = 0; q < 12; q += 2) P(x + 1 + q, y + 4 + Math.round(Math.sin(now / 130 + q / 3)), 2, 8, "#fff");
    }
  }
  if (s && t >= STRIKE.drop && t < STRIKE.hit) {
    const k = (t - STRIKE.drop) / (STRIKE.hit - STRIKE.drop);
    bomb(Math.round(s.x), Math.round(52 + (GY - 52) * k * k));
  }
  if (won) at = prize(cl(e / 900), now);
  if (s && hitT >= 0) blast(s.x, hitT / 950, cur!.correct);

  // The measured miss, from the newest crater to the target.
  const g = cur ? (hitT > 350 ? cur : null) : landed[n - 1],
    gs = cur ? s : lastSpot;
  if (g && gs && !g.correct) {
    const k = cur ? cl((hitT - 350) / 450) : 1,
      color = COL[heatOf(g)],
      to = gs.x + (TX - gs.x) * k;
    for (let x = Math.min(gs.x, to); x < Math.max(gs.x, to); x += 4) P(x, GY + 11, 2, 2, color);
    P(gs.x - 1, GY + 8, 2, 8, color);
    if (k === 1) P(TX - 1, GY + 8, 2, 8, color);
  }

  for (let x = 0; x < W; x += 2) {
    const h = 3 + 3 * Math.sin(x / 15) + 2 * Math.sin(x / 4);
    P(x, 164 - h, 2, h + 4, "#08140f");
  }
  P(0, 164, W, H - 164, "#08140f");

  let pose: [Pose, Pose] = ["hold", "hold"],
    k = 0,
    mood: Mood = "";
  if (cur) {
    if (t < STRIKE.fly + 500) {
      pose = ["hold", "call"];
      k = cl(t / 180);
    } else {
      pose = ["call", "hold"];
      k = cl((t - STRIKE.fly - 500) / 200);
    }
  }
  if (won && e > 150) {
    pose = ["hold", "up"];
    k = cl((e - 150) / 220);
    mood = "up";
  } else if (lost) {
    pose = ["hold", "palm"];
    k = cl((e - 1300) / 350);
    mood = "down";
  }
  man(now, pose, k, !!cur && t > 100 && t < STRIKE.fly + 500, mood, e);
  const newest = cur && hitT >= 0 ? { ...s!, heat: heatOf(cur) } : lastSpot && { ...lastSpot, heat: heatOf(landed[n - 1]!) };
  radar(now, t, s, newest, shipFrom, end, e);

  if (lost && e > 900)
    for (let i = 0; i < 46; i++) {
      const y = (i * 37 + now * 0.22) % H;
      P((i * 53 + y * -0.25 + W) % W, y, 1, 5, "#8fb5cc77");
    }
  if (won && e < PARTY)
    for (let i = 0; i < 40; i++) P((i * 47 + Math.sin(now / 400 + i) * 5) % W, (i * 31 + now / (18 + (i % 9))) % 160, 2, 2, ["#f7c548", "#3ddc97", "#ff6b7d", "#58d6ff"][i % 4]!);
  ctx.restore();
  if (hitT >= 0 && hitT < 70 && !still) P(0, 0, W, 164, "rgba(255,251,224,.4)");
  return at;
}
