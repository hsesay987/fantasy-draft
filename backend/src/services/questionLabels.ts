// Admin classification of trivia questions (Jeopardy boards and Feud surveys): a level (Easy, Medium, Hard) and any
// number of labels the admins make up themselves, like "Kids", "Spicy" or "Sports nerds".

export const LEVELS = [{ value: 1, name: "Easy" }, { value: 2, name: "Medium" }, { value: 3, name: "Hard" }] as const;
/** The most labels the admins can make. */
export const LABEL_MAX = 40;
const NAME_MAX = 30;

/** A label's name as stored, or null when it can't be one. */
export function cleanLabelName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\s+/g, " ").trim();
  return t && t.length <= NAME_MAX ? t : null;
}

export type Classify = { kind: "category" | "survey"; id: string; level?: number | null; labels?: string[] };

/** A classification change from the admin page, checked against the labels that exist. */
export function parseClassify(body: any, known: string[]): Classify | null {
  const kind = body?.kind === "category" || body?.kind === "survey" ? body.kind : null;
  if (!kind || typeof body.id !== "string" || !body.id) return null;
  const out: Classify = { kind, id: body.id };
  if ("level" in body) {
    if (body.level !== null && !LEVELS.some((l) => l.value === body.level)) return null;
    out.level = body.level;
  }
  if ("labels" in body) {
    if (!Array.isArray(body.labels) || body.labels.some((l: unknown) => typeof l !== "string" || !known.includes(l))) return null;
    out.labels = [...new Set(body.labels as string[])];
  }
  return "level" in out || "labels" in out ? out : null;
}

export type ReviewFilter = { pool?: string; status: "active" | "retired" | "flagged" | "all"; level?: number | "none"; label?: string };

/** The database filter for the admin review list. */
export function reviewWhere(f: ReviewFilter) {
  return {
    ...(f.pool ? { pool: f.pool } : {}),
    ...(f.status === "retired" ? { retired: true } : f.status === "active" ? { retired: false } : f.status === "flagged" ? { flagged: true } : {}),
    ...(f.level === "none" ? { level: null } : typeof f.level === "number" ? { level: f.level } : {}),
    ...(f.label ? { labels: { has: f.label } } : {}),
  };
}
