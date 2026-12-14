// Fill with AI: a player gives a theme (and, if they have them, their stat names) and the model writes a draft pool
// scored 0 to 100. The result only fills the editor; the player trims it and publishes through the usual checks.
import { extractJson, type LLM } from "./judge.service";

export type FillRequest = { theme: string; count: number; stats: string[] };
type Fail = { ok: false; status: number; error: string };

/** Model replies are untrusted: every field is read through s(). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const s = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\|/g, "/").replace(/\s+/g, " ").trim().slice(0, max);

export function readFillRequest(body: Loose): ({ ok: true } & FillRequest) | Fail {
  const theme = s(body?.theme, 120);
  if (!theme) return { ok: false, status: 400, error: "Say what the draft is about." };
  const stats = Array.isArray(body?.stats) ? body.stats.map((x: unknown) => s(x, 24)).filter(Boolean) : [];
  if (stats.length > 6) return { ok: false, status: 400, error: "Use at most 6 stats." };
  const count = Math.max(8, Math.min(60, Math.floor(Number(body?.count) || 24)));
  return { ok: true, theme, count, stats };
}

const SYSTEM = `You write the pool for a party draft game: players take turns picking things on a theme, and each thing has a score from 0 to 100 on a few stats.
Pick well-known, real things that clearly fit the theme, all different. Spread the scores: a few great, most middling, a few weak, as a fan would rate them.
A "group" is optional: a short family the thing belongs to (a team, a show, a decade). Use it only if it helps.
Reply with ONLY JSON: {"stats": ["Stat", ...], "items": [{"name": "Thing", "group": "Family", "values": [number per stat, in order]}]}.`;

/** Editor lines ("Name | Group | stat …") and the stat names, or why there are none. */
export async function fillDraft(llm: LLM | null, req: FillRequest): Promise<{ ok: true; stats: string; body: string } | Fail> {
  if (!llm) return { ok: false, status: 503, error: "The AI is resting for today. Try again tomorrow, or fill from Wikipedia." };
  const ask = req.stats.length
    ? `Theme: ${req.theme}\nStats, in this order: ${req.stats.join(", ")}\nWrite ${req.count} things.`
    : `Theme: ${req.theme}\nChoose 3 or 4 short stat names that fit the theme, then write ${req.count} things.`;
  let out: Loose;
  try { out = extractJson(await llm.complete(SYSTEM, ask)); } catch { out = null; }
  const stats: string[] = req.stats.length ? req.stats : Array.isArray(out?.stats) ? out.stats.map((x: unknown) => s(x, 24)).filter(Boolean).slice(0, 6) : [];
  if (!out || !Array.isArray(out.items) || stats.length < 2) return { ok: false, status: 502, error: "The AI didn't give a usable list. Try again or change the theme." };
  const seen = new Set<string>();
  const rows: { name: string; group: string; values: number[] }[] = [];
  for (const it of out.items) {
    const name = s(it?.name, 60);
    const values = Array.isArray(it?.values) ? it.values.map(Number) : [];
    if (!name || seen.has(name.toLowerCase()) || values.length !== stats.length || values.some((v: number) => !Number.isFinite(v))) continue;
    seen.add(name.toLowerCase());
    rows.push({ name, group: s(it?.group, 40), values: values.map((v: number) => Math.round(Math.max(0, Math.min(100, v)))) });
    if (rows.length >= req.count) break;
  }
  if (!rows.length) return { ok: false, status: 502, error: "The AI didn't give a usable list. Try again or change the theme." };
  const grouped = rows.some((r) => r.group);
  return { ok: true, stats: stats.join(", "), body: rows.map((r) => [r.name, ...(grouped ? [r.group || "Other"] : []), ...r.values].join(" | ")).join("\n") };
}
