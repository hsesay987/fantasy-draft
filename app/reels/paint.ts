// Draws reel shapes onto the canvas. The only part of a filter that touches the canvas.
import { PX, type Shape } from "./shapes";

export type ReelFonts = { head: string; body: string };

/** The site's pixel fonts as canvas font families (next/font names them at build time). */
export function reelFonts(): ReelFonts {
  const css = typeof document === "undefined" ? null : getComputedStyle(document.body);
  const v = (name: string) => css?.getPropertyValue(name).trim() || "";
  return { head: `${v("--font-pixelify") || v("--font-press")}, "Courier New", monospace`, body: `${v("--font-vt")}, "Courier New", monospace` };
}

export function paint(ctx: CanvasRenderingContext2D, shapes: Shape[], images: Map<string, HTMLImageElement | null>, fonts: ReelFonts): void {
  for (const s of shapes) {
    if (s.kind === "box") {
      ctx.fillStyle = s.fill;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      if (s.stroke) {
        ctx.strokeStyle = s.stroke;
        ctx.lineWidth = s.line ?? 4;
        ctx.strokeRect(s.x, s.y, s.w, s.h);
      }
    } else if (s.kind === "text") {
      ctx.fillStyle = s.color;
      ctx.font = `${s.size}px ${s.font === "body" ? fonts.body : fonts.head}`;
      ctx.textAlign = s.align ?? "left";
      ctx.textBaseline = "middle";
      ctx.fillText(s.text, s.x, s.y, s.maxW);
    } else {
      const img = s.src ? images.get(s.src) : null;
      ctx.fillStyle = PX.panel2;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      if (img) {
        // Cover the box, keeping the top of the picture (faces sit near the top).
        const scale = Math.max(s.w / img.naturalWidth, s.h / img.naturalHeight);
        const sw = s.w / scale, sh = s.h / scale;
        ctx.drawImage(img, (img.naturalWidth - sw) / 2, 0, sw, sh, s.x, s.y, s.w, s.h);
      } else {
        ctx.fillStyle = PX.fg;
        ctx.font = `${Math.round(s.h / 8)}px ${fonts.head}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(s.label, s.x + s.w / 2, s.y + s.h / 2, s.w - 16);
      }
      ctx.strokeStyle = PX.gold;
      ctx.lineWidth = 6;
      ctx.strokeRect(s.x, s.y, s.w, s.h);
    }
  }
}
