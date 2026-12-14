// Fill a draft pool from a Wikipedia list: find the page from its link, read its tables in the browser, and turn the
// chosen columns into editor lines ("Name | Group | stat | stat"). Raw numbers become 0 to 100 by rank inside the list.
import { LIMITS } from "../topicDraft/custom";

/** A table as plain text: its caption, header names and body rows, one string per cell. */
export type WikiTable = { caption: string; headers: string[]; rows: string[][] };

/** The site and page of a Wikipedia link, or null for anything else. Mobile links read as the desktop site. */
export function wikiPage(link: string): { host: string; page: string } | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`); } catch { return null; }
  const m = /^([a-z-]{2,12})(?:\.m)?\.wikipedia\.org$/i.exec(u.hostname);
  const page = /^\/wiki\/(.+)$/.exec(u.pathname)?.[1];
  if (!m || !page) return null;
  return { host: `${m[1]!.toLowerCase()}.wikipedia.org`, page: decodeURIComponent(page) };
}

const SCALE: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };

/** The first number in a cell, with footnotes, units and money signs ignored and "billion"-style words applied. */
export function numberOf(cell: string): number | null {
  const t = cell.replace(/\[[^\]]*\]/g, " ").replace(/[−–]/g, "-");
  const m = /(-?\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion|trillion)?/i.exec(t);
  if (!m) return null;
  const n = Number(m[1]!.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return m[2] ? n * SCALE[m[2].toLowerCase()]! : n;
}

/** Each value's place in the list as 0 (lowest) to 100 (highest); equal values share a score, a lone value is 50. */
export function rankScale(values: number[]): number[] {
  const distinct = [...new Set(values)].sort((a, b) => a - b);
  if (distinct.length < 2) return values.map(() => 50);
  return values.map((v) => Math.round((distinct.indexOf(v) / (distinct.length - 1)) * 100));
}

const clean = (s: string) => s.replace(/\[[^\]]*\]/g, "").replace(/[†‡§¶*]/g, "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
/** "Height (m)" reads as "Height". */
const statName = (h: string) => clean(h).replace(/\s*\([^)]*\)\s*$/, "").trim() || "Stat";

export type DraftFill = { stats: string; body: string; dropped: number };

/**
 * Editor lines from the chosen columns. Rows with no name, a name seen before, or a missing number are dropped; the
 * first `max` rows that are left make the pool.
 */
export function draftFromTable(t: WikiTable, cols: { name: number; stats: number[]; group?: number }, max = LIMITS.items[1]): DraftFill {
  const seen = new Set<string>();
  const kept: { name: string; group: string; raw: number[] }[] = [];
  for (const r of t.rows) {
    const name = clean(r[cols.name] ?? "");
    const raw = cols.stats.map((c) => numberOf(r[c] ?? ""));
    if (!name || seen.has(name.toLowerCase()) || raw.some((n) => n === null) || kept.length >= max) continue;
    seen.add(name.toLowerCase());
    kept.push({ name, group: cols.group === undefined ? "" : clean(r[cols.group] ?? ""), raw: raw as number[] });
  }
  const scaled = cols.stats.map((_, i) => rankScale(kept.map((k) => k.raw[i]!)));
  const body = kept.map((k, j) => [k.name, ...(cols.group === undefined ? [] : [k.group || "Other"]), ...scaled.map((s) => s[j]!)].join(" | ")).join("\n");
  return { stats: cols.stats.map((c) => statName(t.headers[c] ?? "")).join(", "), body, dropped: t.rows.length - kept.length };
}

/** A table's rows as a grid, cells spanning rows or columns repeated so every row lines up. */
export function gridOf(rows: { th: boolean; text: string; colspan: number; rowspan: number }[][]): { head: boolean; cells: string[] }[] {
  const carry: { text: string; left: number }[] = [];
  return rows.map((cells) => {
    const row: string[] = [];
    const held = () => { while (carry[row.length]?.left) { const h = carry[row.length]!; h.left--; row.push(h.text); } };
    for (const c of cells) {
      held();
      for (let k = 0; k < Math.max(1, c.colspan); k++) { if (c.rowspan > 1) carry[row.length] = { text: c.text, left: c.rowspan - 1 }; row.push(c.text); }
    }
    held();
    return { head: cells.length > 0 && cells.every((c) => c.th), cells: row };
  });
}

/** A grid as a table: the leading all-header rows name the columns ("Height · m"), the rest are the rows. */
export function tableOf(caption: string, grid: { head: boolean; cells: string[] }[]): WikiTable {
  const lead = grid.findIndex((r) => !r.head);
  const headRows = grid.slice(0, lead < 0 ? grid.length : lead);
  const width = Math.max(0, ...grid.map((r) => r.cells.length));
  const headers = Array.from({ length: width }, (_, i) => [...new Set(headRows.map((r) => clean(r.cells[i] ?? "")).filter(Boolean))].join(" · "));
  const rows = grid.slice(headRows.length).filter((r) => !r.head).map((r) => r.cells);
  return { caption: clean(caption) || headers.filter(Boolean).slice(0, 3).join(" · "), headers, rows };
}

/** A page's "wikitable" tables, read in the browser. */
export function tablesFromHtml(html: string): WikiTable[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Inline styles, footnote links and hidden sort keys are not part of what a cell says.
  doc.querySelectorAll("style, script, sup.reference, .sortkey, [style*='display:none']").forEach((e) => e.remove());
  const text = (c: Element) => (c.textContent ?? "").replace(/\s+/g, " ").trim();
  return [...doc.querySelectorAll("table.wikitable")].map((el) => {
    const rows = [...el.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => ({ th: c.tagName === "TH", text: text(c), colspan: Number(c.getAttribute("colspan")) || 1, rowspan: Number(c.getAttribute("rowspan")) || 1 })));
    return tableOf(text(el.querySelector("caption") ?? doc.createElement("i")), gridOf(rows));
  }).filter((t) => t.rows.length > 1 && t.headers.length > 1);
}

/** Columns that make poor stats by default: ranks, years, references, pictures. Still allowed if the author ticks them. */
export const SKIP_STAT = /^(|no\.?|#|rank|pos\.?|peak|year|ref\.?|refs?|image|notes?|comments?)$/i;

/** Fetch a page's tables from the MediaWiki parse API (open to browsers with origin=*). */
export async function fetchWikiTables(link: string): Promise<{ ok: true; tables: WikiTable[] } | { ok: false; error: string }> {
  const p = wikiPage(link);
  if (!p) return { ok: false, error: "Paste a link to a Wikipedia page, like en.wikipedia.org/wiki/List_of_tallest_buildings." };
  try {
    const r = await fetch(`https://${p.host}/w/api.php?action=parse&format=json&formatversion=2&prop=text&redirects=1&origin=*&page=${encodeURIComponent(p.page)}`);
    const j = await r.json();
    if (!r.ok || j.error) return { ok: false, error: "Wikipedia has no page at that link." };
    const tables = tablesFromHtml(String(j.parse?.text ?? ""));
    return tables.length ? { ok: true, tables } : { ok: false, error: "That page has no tables to fill from." };
  } catch {
    return { ok: false, error: "Couldn't reach Wikipedia. Try again." };
  }
}

const mostly = (t: WikiTable, col: number, test: (cell: string) => boolean) => {
  const cells = t.rows.map((r) => r[col] ?? "").filter((c) => c.trim());
  return cells.length > 0 && cells.filter(test).length / cells.length >= 0.6;
};
/** Columns whose cells are mostly numbers: the choices for stats. */
export const numberColumns = (t: WikiTable) => t.headers.map((_, i) => i).filter((i) => mostly(t, i, (c) => numberOf(c) !== null));
/** The first column that is mostly words: the likely names. */
export const nameColumn = (t: WikiTable) => t.headers.findIndex((_, i) => mostly(t, i, (c) => numberOf(c) === null));

/** The editor with a fill in it. A draft needs a lens, so one that weighs every stat evenly goes in when the old lenses don't fit. */
export function applyFill<F extends { body: string; stats?: string; lenses?: string }>(f: F, fill: { stats: string; body: string }): F {
  const n = fill.stats.split(",").filter((s) => s.trim()).length;
  const fits = (f.lenses ?? "").trim() && (f.stats ?? "").split(",").filter((s) => s.trim()).length === n;
  return { ...f, stats: fill.stats, body: fill.body, lenses: fits ? f.lenses : ["Best overall", ...Array(n).fill(2)].join(" | ") };
}

/** The table to start on: the one with the most rows (a page often opens with a small key or legend). */
export const bestTable = (tables: WikiTable[]) => tables.reduce((best, t, i) => (t.rows.length > tables[best]!.rows.length ? i : best), 0);
