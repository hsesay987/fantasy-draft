// The form editor: each kind's lines as rows of labelled boxes. It reads and writes the same "a | b | c" lines the text
// editor uses (see lines.ts), so the two views never disagree and checkCustom sees one format.
import { LIMITS, draftStats, type CustomKind } from "../topicDraft/custom";
import { statLabel } from "../topicDraft/stats";
import type { EditorFields } from "./lines";

/** One box in a row. `weight` is a 0-3 picker, `par` a 2/3/4 picker, `number` a 0-100 score. */
export type Col = { label: string; type: "text" | "number" | "weight" | "par"; optional?: boolean; placeholder?: string };

const text = (label: string, placeholder?: string, optional = false): Col => ({ label, type: "text", placeholder, ...(optional ? { optional } : {}) });
const splitStats = (s?: string) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** The columns of one row for a kind. "lenses" is a draft's second list: how each lens weighs the author's stats. */
export function columnsFor(kind: CustomKind | "lenses", f: EditorFields): Col[] {
  switch (kind) {
    case "draft": return [text("Name", "Pepperoni"), text("Group", "Meat", true), ...splitStats(f.stats).map((s): Col => ({ label: s, type: "number" }))];
    case "lenses": return [text("Lens", "Date night"), ...splitStats(f.stats).map((s): Col => ({ label: s, type: "weight" }))];
    case "hotair": return [text("Question", "Name a pet"), text("Top answer", "Dog"), text("2nd", "Cat"), text("3rd", "Fish"), text("4th", "", true), text("5th", "", true)];
    case "vote": return [text("Prompt", "Pineapple on pizza"), text("Side A", "Fine"), text("Side B", "Crime")];
    case "insync": return [text("One end", "Cold"), text("Other end", "Hot")];
    case "sayless": return [text("Word", "Coffee"), { label: "Par", type: "par" }];
    case "dodge": return [text("Category", "Things in a fridge")];
    case "npat": return [text("Question", "Something in a junk drawer")];
    case "criteria": return [text("Mission", "Survive the all-hands"), text("Blurb", "Sit still, look smart.", true), ...draftStats(f.topic ?? "").map((k): Col => ({ label: cap(statLabel(k, f.topic)), type: "weight" }))];
    case "summit": return [text("Question", "Largest planet?"), text("Right answer", "Jupiter"), text("Wrong answer 1", "Saturn"), text("Wrong answer 2", "Neptune"), text("Wrong answer 3", "Earth")];
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const parts = (l: string) => l.split("|").map((p) => p.trim());
const numeric = (s: string | undefined) => s !== undefined && s !== "" && !Number.isNaN(Number(s));

/** An optional text box with numbers after it (a draft's group, a mission's blurb) may be left out of a line. */
const middleOptional = (cols: Col[]) => cols.findIndex((c, i) => c.optional && c.type === "text" && cols.slice(i + 1).some((d) => d.type !== "text"));

/** Lines as rows, one cell per column. A left-out optional part gets an empty cell so the rest line up. */
export function toRows(body: string, cols: Col[]): string[][] {
  const mid = middleOptional(cols);
  return lines(body).map((l) => {
    const p = parts(l);
    if (mid > 0 && p.length < cols.length && numeric(p[mid])) p.splice(mid, 0, "");
    return cols.map((_, i) => p[i] ?? "");
  });
}

/** Rows back into lines: empty rows dropped, an empty optional middle part left out, blank trailing parts trimmed. */
export function fromRows(rows: string[][], cols: Col[]): string {
  const mid = middleOptional(cols);
  return rows
    .filter((r) => r.some((c) => c.trim()))
    .map((r) => {
      // An untouched weight means 0, written out so the parts after it keep their place.
      const cells = r.map((c, i) => (cols[i]?.type === "weight" && !c.trim() ? "0" : c.trim().replace(/\|/g, "/")));
      if (mid > 0 && !cells[mid]) cells.splice(mid, 1);
      while (cells.length > 1 && !cells[cells.length - 1]) cells.pop();
      return cells.join(" | ");
    })
    .join("\n");
}

/** What one row is called, and many, for "Add a card" and the count. With the most each kind may have. */
export const ROW_NOUN: Record<Exclude<CustomKind, "summit"> | "lenses", { one: string; many: string; max: number }> = {
  draft: { one: "thing", many: "things", max: LIMITS.items[1] }, lenses: { one: "lens", many: "lenses", max: LIMITS.lenses[1] },
  hotair: { one: "question", many: "questions", max: LIMITS.surveys[1] }, vote: { one: "card", many: "cards", max: LIMITS.cards[1] },
  insync: { one: "pair", many: "pairs", max: LIMITS.pairs[1] }, sayless: { one: "word", many: "words", max: LIMITS.words[1] },
  dodge: { one: "category", many: "categories", max: LIMITS.dodgeCategories[1] }, npat: { one: "question", many: "questions", max: LIMITS.npatQuestions[1] },
  criteria: { one: "mission", many: "missions", max: LIMITS.missions[1] },
};

/** A Summit board: categories (lines starting "#") of four clue rows. */
export type Section = { name: string; rows: string[][] };
export const CLUES = 4;

export function toSections(body: string): Section[] {
  const cols = columnsFor("summit", { title: "", description: "", body: "" });
  const out: Section[] = [];
  for (const l of lines(body)) {
    if (l.startsWith("#")) { out.push({ name: l.replace(/^#+/, "").trim(), rows: [] }); continue; }
    if (!out.length) out.push({ name: "", rows: [] });
    out[out.length - 1]!.rows.push(toRows(l, cols)[0]!);
  }
  return out;
}

export function fromSections(sections: Section[]): string {
  const cols = columnsFor("summit", { title: "", description: "", body: "" });
  return sections
    .filter((s) => s.name.trim() || s.rows.some((r) => r.some((c) => c.trim())))
    .map((s) => [`# ${s.name.trim().replace(/\|/g, "/")}`, fromRows(s.rows, cols)].filter(Boolean).join("\n"))
    .join("\n\n");
}
