// Calls for the community: custom games (/custom) and rankings (/rankings). Writes and votes send the account token.
import { API_URL } from "../play/onlineApi";
import type { CustomKind } from "../topicDraft/custom";
import { limitFrom } from "./plan";
import type { RankKind } from "../topicDraft/rankings";

export type Res<T> = { ok: true; data: T } | { ok: false; status: number; error: string; errors?: string[] };

async function call<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<Res<T>> {
  const { token, ...rest } = init;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(rest.headers ?? {}) },
    });
    const data = await res.json().catch(() => ({}));
    // A monthly creation cap (free accounts get one) opens the upgrade sheet as well as returning the error.
    limitFrom(res.status, data);
    if (!res.ok) return { ok: false, status: res.status, error: data.error || (res.status === 401 ? "Sign in to do that." : "Something went wrong. Try again."), errors: data.errors };
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: "Can't reach the server. Check your connection." };
  }
}
const body = (b: unknown) => JSON.stringify(b);

export type GameCard = { id?: string; slug: string; kind: CustomKind; title: string; description: string; author: string; authorUsername?: string | null; summary: string; plays: number; likes: number; dislikes: number; status: string; visibility: string; updatedAt: string; mature?: boolean; featured?: boolean; /** The internal tag: "community" (badge) or "official". */ source?: string; /** An admin pre-approved it for tournament lineups. */ preApproved?: boolean };
export type GameFull = GameCard & { content: unknown; mine: boolean; matureSource?: string | null };
export type ReviewFilter = "unreviewed" | "mature" | "reported" | "hidden" | "all";
export type ReviewAction = "approve" | "mature" | "notmature" | "hide" | "remove";
/** One question the AI check flagged: its number in the game (from 1), the kind of problem, and why. */
export type AiFlag = { n: number; problem: "wrong" | "unclear" | "unfit"; note: string };
export type AdminGame = GameCard & { id: string; reports: number; matureSource: string | null; reviewedAt: string | null; featuredAt: string | null; aiFlags?: AiFlag[] | null; aiCheckedAt?: string | null };
/** Games also have "In the game": the decks an admin added to the game as Community picks. */
export type GameFilter = ReviewFilter | "featured" | "flagged";
export type GameAction = ReviewAction | "feature" | "unfeature" | "official" | "community" | "preapprove" | "unpreapprove";

export const customApi = {
  browse: (q: { kind?: CustomKind; sort?: "popular" | "new" | "top"; mature?: "1"; q?: string; page?: string } = {}) => call<{ games: GameCard[]; more: boolean }>(`/custom?${new URLSearchParams(q as Record<string, string>)}`),
  open: (slug: string, token?: string | null) => call<{ game: GameFull }>(`/custom/${encodeURIComponent(slug)}`, { token }),
  mine: (token: string) => call<{ games: GameCard[] }>("/custom/mine", { token }),
  save: (token: string, input: unknown, id?: string) => call<{ game: GameCard & { id: string; errors?: string[] } }>(id ? `/custom/${id}` : "/custom", { method: id ? "PUT" : "POST", body: body(input), token }),
  publish: (token: string, id: string) => call<{ game: GameCard }>(`/custom/${id}/publish`, { method: "POST", body: body({ visibility: "public" }), token }),
  unpublish: (token: string, id: string) => call<{ game: GameCard }>(`/custom/${id}/unpublish`, { method: "POST", body: "{}", token }),
  remove: (token: string, id: string) => call<{ ok: true }>(`/custom/${id}`, { method: "DELETE", token }),
  /** Fill with AI: a draft pool's editor lines from a theme. Costs one AI prompt. */
  fill: (token: string, input: { theme: string; count: number; stats: string[] }) => call<{ stats: string; body: string }>("/custom/fill", { method: "POST", body: body(input), token }),
  played: (slug: string) => call<{ ok: true }>(`/custom/${slug}/play`, { method: "POST", body: "{}" }),
  rate: (token: string, slug: string, value: 1 | -1) => call<{ likes: number; dislikes: number }>(`/custom/${slug}/rate`, { method: "POST", body: body({ value }), token }),
  report: (token: string, slug: string, reason: string) => call<{ ok: true }>(`/custom/${slug}/report`, { method: "POST", body: body({ reason }), token }),
  review: (token: string, filter: GameFilter, kind?: CustomKind) => call<{ games: AdminGame[] }>(`/custom/admin/review?${new URLSearchParams({ filter, ...(kind ? { kind } : {}) })}`, { token }),
  /** The decks an admin added to the game. */
  /** Decks a host can plan into a tournament lineup: pre-approved ones and Community picks. */
  lineup: () => call<{ games: GameCard[] }>("/custom/lineup"),
  featured: () => call<{ games: (GameCard & { content?: unknown })[] }>("/custom/featured"),
  adminOpen: (token: string, slug: string) => call<{ game: AdminGame & { content: unknown } }>(`/custom/admin/open/${encodeURIComponent(slug)}`, { token }),
  decide: (token: string, id: string, action: GameAction) => call<{ game: AdminGame }>(`/custom/admin/${id}/review`, { method: "POST", body: body({ action }), token }),
};

export type ListCard = { id: string; slug: string; kind: RankKind; topicId: string | null; title: string; description: string; author: string; entries: number; votes: number; status: string; updatedAt: string; publishedAt: string | null; mature?: boolean };
export type AdminList = ListCard & { authorId: string | null; reports: number; matureSource: string | null; reviewedAt: string | null };
export type RankEntry = { id: string; key: string; sortOrder: number; name: string; topicId: string | null; entitySlug: string | null; imageQuery: string | null; ups: number; downs: number; score: number; mine: 1 | -1 | 0 };
export type FoundEntity = { topicId: string; entitySlug: string; name: string; imageQuery: string | null };

export type RankHub = { builtIn: ListCard[]; categories: ListCard[]; stats: ListCard[]; top: ListCard[]; newest: ListCard[] };
/** One row of a stat list next to the stat: `gap` above 0 means players rank it higher than its stat does. */
export type TuningRow = { key: string; name: string; value: number | null; ups: number; downs: number; score: number; statRank: number | null; communityRank: number | null; gap: number | null; base?: number | null; changed?: boolean; suggested?: number | null };
/** One logged stat change; `to: null` means it was put back to the number it shipped with. */
export type StatChangeRow = { topicId: string; itemId: string; stat: string; name: string; from: number; to: number | null; base?: number | null; byId: string | null; createdAt: string };
export type Tuning = { list: ListCard; stat: { key: string; label: string; best: string }; rows: TuningRow[] };

/** An admin's CSV of a list, as text, for the browser to save. */
async function csvOf(token: string, slug: string): Promise<Res<{ csv: string; filename: string }>> {
  try {
    const res = await fetch(`${API_URL}/rankings/admin/csv/${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return { ok: false, status: res.status, error: (await res.json().catch(() => ({}))).error || "Couldn't make the CSV." };
    return { ok: true, data: { csv: await res.text(), filename: `${slug}.csv` } };
  } catch {
    return { ok: false, status: 0, error: "Can't reach the server. Check your connection." };
  }
}

export const rankApi = {
  hub: (mature = false) => call<RankHub>(mature ? "/rankings?mature=1" : "/rankings"),
  open: (slug: string, token?: string | null) => call<{ list: ListCard & { mine: boolean; matureSource?: string | null }; entries: RankEntry[] }>(`/rankings/${encodeURIComponent(slug)}`, { token }),
  vote: (token: string, entryId: string, value: 1 | -1) => call<{ ups: number; downs: number; score: number; mine: 1 | -1 | 0 }>(`/rankings/entries/${entryId}/vote`, { method: "POST", body: body({ value }), token }),
  mine: (token: string) => call<{ lists: ListCard[] }>("/rankings/mine", { token }),
  save: (token: string, input: unknown, id?: string) => call<{ list: ListCard; errors?: string[] }>(id ? `/rankings/${id}` : "/rankings", { method: id ? "PUT" : "POST", body: body(input), token }),
  publish: (token: string, id: string) => call<{ list: ListCard }>(`/rankings/${id}/publish`, { method: "POST", body: "{}", token }),
  unpublish: (token: string, id: string) => call<{ list: ListCard }>(`/rankings/${id}/unpublish`, { method: "POST", body: "{}", token }),
  remove: (token: string, id: string) => call<{ ok: true }>(`/rankings/${id}`, { method: "DELETE", token }),
  report: (token: string, slug: string, reason: string) => call<{ ok: true }>(`/rankings/${slug}/report`, { method: "POST", body: body({ reason }), token }),
  review: (token: string, filter: ReviewFilter) => call<{ lists: AdminList[] }>(`/rankings/admin/review?${new URLSearchParams({ filter })}`, { token }),
  decide: (token: string, id: string, action: ReviewAction) => call<{ list: AdminList }>(`/rankings/admin/${id}/review`, { method: "POST", body: body({ action }), token }),
  tuning: (token: string, slug: string) => call<Tuning>(`/rankings/admin/tuning/${encodeURIComponent(slug)}`, { token }),
  approveStat: (token: string, slug: string, key: string, value: number) => call<{ row: TuningRow | null }>(`/rankings/admin/tuning/${encodeURIComponent(slug)}/approve`, { method: "POST", body: body({ key, value }), token }),
  undoStat: (token: string, slug: string, key: string) => call<{ row: TuningRow | null }>(`/rankings/admin/tuning/${encodeURIComponent(slug)}/undo`, { method: "POST", body: body({ key }), token }),
  statChanges: (token: string) => call<{ changes: StatChangeRow[] }>("/rankings/admin/stat-changes", { token }),
  statOverrides: () => call<{ overrides: { topicId: string; itemId: string; stat: string; value: number }[] }>("/rankings/stat-overrides"),
  csv: csvOf,
  entities: (topic: string, q: string) => call<{ items: FoundEntity[] }>(`/rankings/entities?${new URLSearchParams({ topic, q })}`),
};
