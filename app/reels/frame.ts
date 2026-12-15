// Game reels: the fixed numbers of a reel and the small pure helpers the recorder uses.

export const REEL_W = 720, REEL_H = 1280, REEL_FPS = 30;
/** Longest a reel films before the end card: two minutes, room for a whole game. */
export const FILM_MAX_MS = 120_000, END_CARD_MS = 2_000;

/** Tried in order: MP4 first, since that is what TikTok and Instagram take most happily. */
const MIMES: { mime: string; ext: "mp4" | "webm" }[] = [
  { mime: "video/mp4;codecs=avc1,mp4a", ext: "mp4" },
  { mime: "video/mp4", ext: "mp4" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
  { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
  { mime: "video/webm", ext: "webm" },
];

/** The first video type this browser can record, or null if it can record none. */
export function pickMime(supported: (type: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null {
  return MIMES.find((m) => supported(m.mime)) ?? null;
}

/** The part of a source frame to draw so it fills the destination without stretching (centre crop). */
export function coverRect(srcW: number, srcH: number, dstW: number, dstH: number): { sx: number; sy: number; sw: number; sh: number } {
  const want = dstW / dstH;
  if (srcW / srcH > want) {
    const sw = srcH * want;
    return { sx: (srcW - sw) / 2, sy: 0, sw, sh: srcH };
  }
  const sh = srcW / want;
  return { sx: 0, sy: (srcH - sh) / 2, sw: srcW, sh };
}

export function reelFileName(game: string, at: Date, ext: "mp4" | "webm"): string {
  return `toppic-${game}-${at.toISOString().slice(0, 10)}.${ext}`;
}
