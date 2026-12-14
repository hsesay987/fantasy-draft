// AI check of community questions: when a player publishes trivia (Summit), a survey deck (Hot Air), NPAT questions or
// Dodge categories, one model reads them and flags any with a wrong answer, unclear wording, or content that does not
// fit a party game. Flags go to the admin Community hub; they never block publishing, and a model outage means no check.
import { extractJson, type LLM } from "./judge.service";

export const PROBLEMS = ["wrong", "unclear", "unfit"] as const;
export type Problem = (typeof PROBLEMS)[number];
/** One flagged question: its number in the game (from 1), what is wrong, and the model's short reason. */
export type AiFlag = { n: number; problem: Problem; note: string };

/** Stored content and model replies are untrusted: every field is read through s(). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const MAX_LINES = 120;
const s = (v: unknown, max = 200) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** The game's questions as numbered lines for the model; empty for games that are not questions. */
export function questionLines(kind: string, content: unknown): string[] {
  const c = (content ?? {}) as Loose;
  let lines: string[] = [];
  if (kind === "summit") lines = (c.categories ?? []).flatMap((cat: Loose) => (cat?.clues ?? []).map((q: Loose) => `[${s(cat.name, 60)}] ${s(q?.q)} Right: ${s(q?.right, 80)}. Wrong: ${(q?.wrong ?? []).map((w: unknown) => s(w, 80)).join("; ")}`));
  else if (kind === "hotair") lines = (c.surveys ?? []).map((v: Loose) => `${s(v?.q)} Answers, most popular first: ${(v?.answers ?? []).map((a: unknown) => s(a, 60)).join("; ")}`);
  else if (kind === "npat") lines = (c.questions ?? []).map((q: unknown) => s(q));
  else if (kind === "dodge") lines = (c.categories ?? []).map((q: unknown) => s(q));
  return lines.slice(0, MAX_LINES).map((l, i) => `${i + 1}. ${l}`);
}

const GUIDE: Record<string, string> = {
  summit: "Multiple-choice trivia. Flag a clue as wrong if the Right answer is false, or if a Wrong answer is also correct.",
  hotair: "Survey questions where players guess the most popular answers. Flag as wrong if the answers don't answer the question.",
  npat: "Open prompts answered with a word starting with a given letter. Flag as unclear if few things could answer it.",
  dodge: "Categories players name things from. Flag as unclear if the category is too vague or has almost no members.",
};

const SYSTEM = (kind: string) => `You check questions players wrote for a party game before other players see them.
${GUIDE[kind] ?? ""}
Problems: "wrong" (a factual mistake), "unclear" (confusing, ambiguous or unanswerable), "unfit" (hateful, or targets a real private person).
Only flag real problems; opinions, jokes and easy questions are fine. Spelling slips are fine.
Reply with ONLY JSON: {"flags": [{"n": question number, "problem": "wrong" | "unclear" | "unfit", "note": "one short sentence"}]}. Use [] when all are fine.`;

/** Flags for a game's questions: [] when all are fine or there are none, null when the check could not run. */
export async function checkQuestions(llm: LLM | null, kind: string, content: unknown): Promise<AiFlag[] | null> {
  const lines = questionLines(kind, content);
  if (!lines.length) return [];
  if (!llm) return null;
  try {
    const out = extractJson(await llm.complete(SYSTEM(kind), lines.join("\n")));
    if (!out || !Array.isArray(out.flags)) return null;
    const seen = new Set<number>();
    const flags: AiFlag[] = [];
    for (const f of out.flags) {
      const n = Number(f?.n);
      if (!Number.isInteger(n) || n < 1 || n > lines.length || seen.has(n) || !PROBLEMS.includes(f?.problem)) continue;
      seen.add(n);
      flags.push({ n, problem: f.problem, note: s(f?.note, 160) });
    }
    return flags.sort((a, b) => a.n - b.n);
  } catch {
    return null;
  }
}
