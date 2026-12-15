// What a reel filter draws: plain shapes in canvas pixels (720×1280), so layouts can be tested without a canvas.
import { REEL_H, REEL_W } from "./frame";

/** The pixel theme's colours (app/components/pixel/pixel.css). */
export const PX = { bg: "#120d2b", panel: "#251b57", panel2: "#2f2370", ink: "#070419", fg: "#f1ecff", dim: "#9b90d6", lav: "#b9a4ff", rose: "#ff4d6d", gold: "#ffd23f", mint: "#3ddc97", sky: "#4cc9f0" };

type Base = { id?: string };
export type Shape = Base & (
  | { kind: "box"; x: number; y: number; w: number; h: number; fill: string; stroke?: string; line?: number }
  | { kind: "text"; x: number; y: number; text: string; size: number; color: string; align?: "left" | "center" | "right"; maxW?: number; font?: "head" | "body" }
  | { kind: "picture"; x: number; y: number; w: number; h: number; src: string | null; label: string }
);

const bounds = (s: Shape) => (s.kind === "text" ? null : { x: s.x, y: s.y, w: s.w, h: s.h });

/** The id of the topmost shape with an id under the point, or null. */
export function hit(shapes: Shape[], x: number, y: number): string | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]!;
    const b = bounds(s);
    if (s.id && b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return s.id;
  }
  return null;
}

/** TopPic's mark, bottom right of every frame. */
export function mark(): Shape[] {
  return [
    { kind: "box", x: REEL_W - 236, y: REEL_H - 84, w: 212, h: 56, fill: PX.ink + "cc" },
    { kind: "text", x: REEL_W - 130, y: REEL_H - 46, text: "toppic.io", size: 22, color: PX.gold, align: "center" },
  ];
}

/** The last 2 seconds of every reel. */
export function endCard(): Shape[] {
  return [
    { kind: "box", x: 0, y: 0, w: REEL_W, h: REEL_H, fill: PX.bg },
    { kind: "text", x: REEL_W / 2, y: 560, text: "TopPic", size: 72, color: PX.gold, align: "center" },
    { kind: "box", x: 80, y: 640, w: REEL_W - 160, h: 120, fill: PX.panel, stroke: PX.gold, line: 6 },
    { kind: "text", x: REEL_W / 2, y: 714, text: "Play it at toppic.io", size: 30, color: PX.fg, align: "center", maxW: REEL_W - 200 },
  ];
}

/** Greedy word wrap by character count; a word longer than the line gets a line of its own. */
export function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Where the player's face sits in a front-camera selfie. Every filter leaves it clear, so the person is always in the
 * shot with the game around them. Top Rung's ladder may run up the right edge beside it.
 */
export const FACE = { x: 0, y: 440, w: 600, h: 340 } as const;

/** The shapes that cover any part of the face zone (for tests). */
export function overFace(shapes: Shape[]): Shape[] {
  const inside = (x: number, y: number, w: number, h: number) => x < FACE.x + FACE.w && x + w > FACE.x && y < FACE.y + FACE.h && y + h > FACE.y;
  return shapes.filter((s) => (s.kind === "text" ? inside(s.x - 1, s.y - s.size / 2, 2, s.size) : inside(s.x, s.y, s.w, s.h)));
}
