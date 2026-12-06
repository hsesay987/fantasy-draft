// Account icons: one of the topic glyphs on a chosen background colour. Kept small and checked on both sides, so a
// stored avatar is always something the web can draw.

export const AVATAR_GLYPHS = [
  "fictional", "superheroes", "villains", "anime", "pokemon", "videogames", "disney", "movies", "cartoon", "nba", "nfl", "football",
  "films", "shows", "music", "books", "geography", "flags", "food", "history", "mythology", "animals", "celebrities", "mystery",
] as const;
export const AVATAR_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#64748b", "#111827", "#f5f5f4"] as const;

export type Avatar = { glyph: string; bg: string; fg: string };

/** The avatar to store, or null to clear it; undefined when the input is not a valid avatar. */
export function cleanAvatar(input: unknown): Avatar | null | undefined {
  if (input === null) return null;
  if (!input || typeof input !== "object") return undefined;
  const a = input as Record<string, unknown>;
  const ok = (v: unknown, list: readonly string[]) => typeof v === "string" && list.includes(v);
  if (!ok(a.glyph, AVATAR_GLYPHS) || !ok(a.bg, AVATAR_COLORS) || !ok(a.fg, AVATAR_COLORS) || a.bg === a.fg) return undefined;
  return { glyph: a.glyph as string, bg: a.bg as string, fg: a.fg as string };
}
