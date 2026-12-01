// Open Trivia DB (https://opentdb.com, CC BY-SA 4.0): ready-made multiple-choice questions, turned into Jeopardy columns.
// Each column takes four questions of rising difficulty: easy, easy or medium, medium, hard.
import type { Clue, TriviaCategory } from "../shared/topicDraft/trivia/types";
import { getJson } from "./http";
import { seeded } from "./build";

/** Trivia pool -> Open Trivia DB category id, and the name its Jeopardy columns get. */
export const OPENTDB: Record<string, { cat: number; label: string }> = {
  anime: { cat: 31, label: "Anime & Manga" },
  films: { cat: 11, label: "Film" },
  shows: { cat: 14, label: "TV" },
  music: { cat: 12, label: "Music" },
  videogames: { cat: 15, label: "Video Games" },
  books: { cat: 10, label: "Books" },
  geography: { cat: 22, label: "Geography" },
  history: { cat: 23, label: "History" },
  superheroes: { cat: 29, label: "Comics" },
};

export type RawQ = { difficulty: string; question: string; correct_answer: string; incorrect_answers: string[] };
type Diff = "easy" | "medium" | "hard";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dec = (s: string) => decodeURIComponent(s).replace(/\s+/g, " ").trim();
const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Every multiple-choice question in one category. The API serves 50 per call and asks for one call per 5 seconds. */
export async function fetchCategory(cat: number): Promise<RawQ[]> {
  const { token } = await getJson<{ token: string }>("https://opentdb.com/api_token.php?command=request");
  const out: RawQ[] = [];
  let amount = 50;
  for (;;) {
    await sleep(5200);
    const r = await getJson<{ response_code: number; results: RawQ[] }>(`https://opentdb.com/api.php?amount=${amount}&category=${cat}&type=multiple&encode=url3986&token=${token}`);
    if (r.response_code === 5) { await sleep(6000); continue; } // rate limited
    if ((r.response_code === 1 || r.response_code === 4) && amount > 1) { amount = Math.ceil(amount / 2); continue; } // fewer left than asked for
    if (r.response_code !== 0 || !r.results.length) break; // the token has seen every question
    out.push(...r.results.map((q) => ({ difficulty: dec(q.difficulty), question: dec(q.question), correct_answer: dec(q.correct_answer), incorrect_answers: q.incorrect_answers.map(dec) })));
  }
  return out;
}

/** A question that fits on a Jeopardy board: short answer buttons, four distinct options, and a question that does not give the answer away. */
export function toClue(q: RawQ): Clue | null {
  const right = q.correct_answer;
  const wrong = q.incorrect_answers;
  if (q.question.length < 15 || q.question.length > 170 || wrong.length !== 3) return null;
  if ([right, ...wrong].some((a) => !a || a.length > 45)) return null;
  if (new Set([right, ...wrong].map(fold)).size !== 4) return null;
  if (fold(right).length > 3 && fold(q.question).includes(fold(right))) return null;
  // Answers that only make sense next to the question's own wording ("All of the above") or that date badly.
  if (/\b(all|none) of the (above|these)\b/i.test([right, ...wrong].join(" "))) return null;
  if (/\b(currently|as of|this year|recently|latest)\b/i.test(q.question)) return null;
  return { q: q.question, right, wrong };
}

/** Deals the questions into columns of four, easiest first, named "<label> Mix 1", "<label> Mix 2"... */
export function buildOpenTdbCategories(raw: RawQ[], label: string, rand = seeded(3)): TriviaCategory[] {
  const by: Record<Diff, Clue[]> = { easy: [], medium: [], hard: [] };
  const seen = new Set<string>();
  for (const q of raw) {
    const c = toClue(q);
    const d = q.difficulty as Diff;
    if (!c || !by[d] || seen.has(fold(c.q))) continue;
    seen.add(fold(c.q));
    by[d].push(c);
  }
  for (const list of Object.values(by)) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; }
  const out: TriviaCategory[] = [];
  for (;;) {
    const first = by.easy.pop();
    const second = by.easy.length > by.medium.length ? by.easy.pop() : by.medium.pop();
    const third = by.medium.pop();
    const fourth = by.hard.pop() ?? by.medium.pop();
    if (!first || !second || !third || !fourth) break;
    out.push({ name: `${label} Mix ${out.length + 1}`, clues: [first, second, third, fourth] });
  }
  return out;
}
