// Community rankings: players thumb entries up or down; TopPic keeps the built-in lists, players write their own.
// The rules live here; storage is behind RankStore (Postgres in rankings.store.ts, memory in rankings.memory.ts).
import crypto from "crypto";
import { LIST_LIMITS, checkRankList, cleanEntries, listText, statOfList, wilson, type BuiltInList, type RankEntrySpec, type RankKind } from "../shared/topicDraft/rankings";
import { getCatalog } from "../shared/topicDraft/catalogs";
import { statDef } from "../shared/topicDraft/stats";
import type { Moderation } from "../lib/moderation";
import { HIDDEN, REVIEW_WHERE, isReviewAction, matureFrom, reviewFilter, reviewPatch, type ReviewFilter } from "./review";

export type ListRow = {
  id: string; slug: string; kind: RankKind; topicId: string | null; authorId: string | null; authorName: string | null;
  title: string; description: string; status: string; reports: number; votes: number; entryCount: number;
  updatedAt: Date; publishedAt: Date | null;
  mature: boolean; matureSource: string | null; reviewedAt: Date | null;
};
export type EntryRow = {
  id: string; listId: string; key: string; name: string; topicId: string | null; entitySlug: string | null; imageQuery: string | null;
  ups: number; downs: number; score: number; sortOrder: number; hidden: boolean;
};

export interface RankStore {
  listBySlug(slug: string): Promise<ListRow | null>;
  listById(id: string): Promise<ListRow | null>;
  /** Entries that are not hidden, in any order. */
  entries(listId: string): Promise<EntryRow[]>;
  entry(id: string): Promise<EntryRow | null>;
  /** This voter's thumbs on a list, by entry id. */
  myVotes(listId: string, userId: string): Promise<Record<string, 1 | -1>>;
  /** Set (1 or -1) or clear (0) one vote, recount the entry, store its score and the list's vote total, and return the counts. */
  vote(entryId: string, userId: string, value: 1 | -1 | 0, score: (ups: number, downs: number) => number): Promise<{ ups: number; downs: number; score: number }>;
  createList(row: { slug: string; kind: RankKind; topicId?: string | null; authorId?: string | null; title: string; description: string; status?: string }): Promise<ListRow>;
  updateList(id: string, patch: Partial<Pick<ListRow, "title" | "description" | "status" | "publishedAt" | "mature" | "matureSource" | "reviewedAt" | "reports">>): Promise<ListRow>;
  /**
   * Make a list's entries match `specs`, by key, in order. Entries whose key stays keep their votes.
   * Missing entries are deleted (with their votes), or hidden when `hideMissing` (built-in lists).
   */
  setEntries(listId: string, specs: RankEntrySpec[], hideMissing: boolean): Promise<void>;
  byAuthor(authorId: string): Promise<ListRow[]>;
  countByAuthor(authorId: string): Promise<number>;
  /** Published lists of a kind, most voted or newest first, without those reported `hideReportedAt` times or more. */
  browse(q: { kind: RankKind; sort: "top" | "new"; hideReportedAt: number; take: number; skip: number; mature?: boolean }): Promise<ListRow[]>;
  /** Players' lists for the admin review page, newest change first. */
  review(q: { filter: ReviewFilter; take: number }): Promise<ListRow[]>;
  /** Save one report; false when this user already reported the list. */
  report(listId: string, userId: string, reason: string): Promise<boolean>;
}

export type Fail = { ok: false; status: number; error: string; errors?: string[] };
const fail = (status: number, error: string, errors?: string[]): Fail => ({ ok: false, status, error, errors });
const newSlug = () => Array.from(crypto.randomBytes(8), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");

export const REPORT_REASONS = ["offensive", "wrong", "spam", "copied", "other"] as const;
export const PAGE = 24;

/** What anyone may see of a list on a card. */
export function card(l: ListRow) {
  return {
    id: l.id, slug: l.slug, kind: l.kind, topicId: l.topicId, title: l.title, description: l.description,
    author: l.kind === "player" ? l.authorName ?? "A player" : "TopPic", entries: l.entryCount, votes: l.votes,
    status: l.status, mature: l.mature, updatedAt: l.updatedAt.toISOString(), publishedAt: l.publishedAt?.toISOString() ?? null,
  };
}
export type Card = ReturnType<typeof card>;

const view = (e: EntryRow, mine: 1 | -1 | 0 = 0) => ({ id: e.id, key: e.key, sortOrder: e.sortOrder, name: e.name, topicId: e.topicId, entitySlug: e.entitySlug, imageQuery: e.imageQuery, ups: e.ups, downs: e.downs, score: e.score, mine });
/** Best first: score, then more votes, then the order the list was written in. */
const ranked = (es: EntryRow[]) => [...es].sort((a, b) => b.score - a.score || b.ups + b.downs - (a.ups + a.downs) || a.sortOrder - b.sortOrder);

/** One ranking with its entries in order, and the viewer's own thumbs. Drafts open only for their author. */
export async function open(store: RankStore, slug: string, viewerId?: string) {
  const l = await store.listBySlug(slug);
  const mine = !!viewerId && l?.authorId === viewerId;
  if (!l || l.status === "removed" || (l.status !== "published" && !mine)) return fail(404, "List not found.");
  const [es, votes] = await Promise.all([store.entries(l.id), viewerId ? store.myVotes(l.id, viewerId) : Promise.resolve({} as Record<string, 1 | -1>)]);
  return { ok: true as const, list: { ...card(l), mine, ...(mine ? { matureSource: l.matureSource } : {}) }, entries: ranked(es).map((e) => view(e, votes[e.id] ?? 0)) };
}

/** Thumb an entry. The same thumb again clears it; the other thumb replaces it. */
export async function vote(store: RankStore, entryId: string, userId: string, value: unknown) {
  if (value !== 1 && value !== -1) return fail(400, "Not a valid vote.");
  const e = await store.entry(entryId);
  const l = e && !e.hidden ? await store.listById(e.listId) : null;
  if (!e || !l || l.status !== "published") return fail(404, "That entry isn't open for votes.");
  const current = (await store.myVotes(l.id, userId))[e.id] ?? 0;
  const next = current === value ? 0 : value;
  const r = await store.vote(e.id, userId, next, wilson);
  return { ok: true as const, ...r, mine: next };
}

/** Create a player's list, or save changes to their own. Unfinished lists are kept with their problems; publishing needs a clean one. */
/** `moderate` checks an edit to a published list before it goes live (an unchecked edit drops the list to draft instead). */
export async function saveList(store: RankStore, authorId: string, input: unknown, id?: string, moderate?: (t: unknown[]) => Promise<Moderation>) {
  const checked = checkRankList(input);
  const raw = (input ?? {}) as Record<string, unknown>;
  // An unfinished list is kept with the entries that passed, so a save never loses good work; publishing needs a clean one.
  const data = checked.ok ? checked.data : {
    title: String(raw.title ?? "").replace(/\s+/g, " ").trim().slice(0, LIST_LIMITS.title[1]) || "Untitled list",
    description: String(raw.description ?? "").replace(/\s+/g, " ").trim().slice(0, LIST_LIMITS.description),
    entries: cleanEntries(raw.entries).entries.slice(0, LIST_LIMITS.entries[1]),
  };
  let l: ListRow;
  if (id) {
    const found = await store.listById(id);
    if (!found || found.kind !== "player" || found.authorId !== authorId || found.status === "removed") return fail(404, "List not found.");
    const live = found.status === "published" || found.status === "hidden";
    let filter: boolean | undefined;
    if (live && checked.ok && moderate) {
      const mod = await moderate(listText(checked.data));
      if (!mod.ok) return fail(400, mod.reason ?? "Please keep it friendly.");
      filter = !!mod.mature;
    }
    // A hidden list stays hidden; an unfinished edit drops a published list to draft. Any change to live work goes back for review.
    const status = checked.ok || found.status !== "published" ? {} : { status: "draft" };
    l = await store.updateList(id, { title: data.title, description: data.description, ...status, ...matureFrom(found, raw.mature, filter), ...(live ? { reviewedAt: null } : {}) });
  } else {
    if ((await store.countByAuthor(authorId)) >= LIST_LIMITS.perAuthor) return fail(403, `You can keep up to ${LIST_LIMITS.perAuthor} lists. Delete one to make another.`);
    l = await store.createList({ slug: newSlug(), kind: "player", authorId, title: data.title, description: data.description });
    if (raw.mature === true) l = await store.updateList(l.id, matureFrom(null, true, undefined));
  }
  await store.setEntries(l.id, data.entries, false);
  const saved = (await store.listById(l.id))!;
  return { ok: true as const, list: card(saved), ...("errors" in checked ? { errors: checked.errors } : {}) };
}

export async function publishList(store: RankStore, moderate: (t: unknown[]) => Promise<Moderation>, authorId: string, id: string) {
  const l = await store.listById(id);
  if (!l || l.kind !== "player" || l.authorId !== authorId || l.status === "removed") return fail(404, "List not found.");
  if (l.status === "hidden") return fail(403, HIDDEN);
  const entries = await store.entries(id);
  const checked = checkRankList({ title: l.title, description: l.description, entries: entries.sort((a, b) => a.sortOrder - b.sortOrder).map((e) => e.topicId ? { topicId: e.topicId, entitySlug: e.entitySlug } : { name: e.name }) });
  if ("errors" in checked) return fail(400, "Fix your list before publishing.", checked.errors);
  const mod = await moderate(listText(checked.data));
  if (!mod.ok) return fail(400, mod.reason ?? "Please keep it friendly.");
  const updated = await store.updateList(id, { status: "published", publishedAt: l.publishedAt ?? new Date(), ...matureFrom(l, undefined, !!mod.mature), reviewedAt: l.status === "published" ? l.reviewedAt : null });
  return { ok: true as const, list: card(updated) };
}

export async function unpublishList(store: RankStore, authorId: string, id: string) {
  const l = await store.listById(id);
  if (!l || l.kind !== "player" || l.authorId !== authorId || l.status === "removed") return fail(404, "List not found.");
  if (l.status === "hidden") return fail(403, HIDDEN);
  return { ok: true as const, list: card(await store.updateList(id, { status: "draft" })) };
}

/** Removing keeps the row (and its votes) for the record; it disappears everywhere. Admins may remove any player list. */
export async function removeList(store: RankStore, userId: string, id: string, admin = false) {
  const l = await store.listById(id);
  if (!l || l.kind !== "player" || (!admin && l.authorId !== userId)) return fail(404, "List not found.");
  await store.updateList(id, { status: "removed" });
  return { ok: true as const };
}

export async function mineLists(store: RankStore, authorId: string) {
  return (await store.byAuthor(authorId)).filter((l) => l.status !== "removed").map(card);
}

export async function reportList(store: RankStore, slug: string, userId: string, reason: unknown) {
  if (!REPORT_REASONS.includes(reason as never)) return fail(400, "Not a valid report.");
  const l = await store.listBySlug(slug);
  if (!l || l.status !== "published") return fail(404, "List not found.");
  if (l.kind !== "player") return fail(400, "TopPic's own lists can't be reported. Send feedback instead.");
  await store.report(l.id, userId, reason as string);
  return { ok: true as const };
}

/** The rankings page: TopPic's lists, then players' lists by votes and by date. */
/** `mature` shows players' mature lists too; TopPic's own lists never are. */
export async function hub(store: RankStore, mature = false) {
  const q = { hideReportedAt: LIST_LIMITS.hideAtReports, take: PAGE, skip: 0, mature };
  const [games, topics, categories, stats, top, newest] = await Promise.all([
    store.browse({ ...q, kind: "games", sort: "top" }), store.browse({ ...q, kind: "topics", sort: "top" }),
    store.browse({ ...q, kind: "category", sort: "top", take: 100 }), store.browse({ ...q, kind: "stat", sort: "top", take: 300 }),
    store.browse({ ...q, kind: "player", sort: "top" }), store.browse({ ...q, kind: "player", sort: "new" }),
  ]);
  return { ok: true as const, builtIn: [...games, ...topics].map(card), categories: categories.map(card).sort((a, b) => a.title.localeCompare(b.title)), stats: stats.map(card), top: top.map(card), newest: newest.map(card) };
}

/** Make TopPic's own lists match the site: create missing lists, add and rename entries, hide what's gone. Safe to run again. */
export async function syncBuiltIns(store: RankStore, lists: BuiltInList[]) {
  for (const b of lists) {
    let l = await store.listBySlug(b.slug);
    if (!l) l = await store.createList({ slug: b.slug, kind: b.kind, topicId: b.topicId ?? null, title: b.title, description: b.description, status: "published" });
    else if (l.title !== b.title || l.description !== b.description || l.status !== "published") l = await store.updateList(l.id, { title: b.title, description: b.description, status: "published" });
    if (!l.publishedAt) await store.updateList(l.id, { publishedAt: new Date() });
    await store.setEntries(l.id, b.entries, true);
  }
  return lists.length;
}

/** The admin's view of a player's list: its labels and when it was last reviewed. */
export function adminCard(l: ListRow) {
  return { ...card(l), authorId: l.authorId, reports: l.reports, matureSource: l.matureSource, reviewedAt: l.reviewedAt?.toISOString() ?? null };
}

export async function reviewLists(store: RankStore, query: Record<string, unknown>) {
  return { ok: true as const, lists: (await store.review({ filter: reviewFilter(query.filter), take: 100 })).map(adminCard) };
}

/** An admin's decision on a player's list (see review.ts). TopPic's own lists are not reviewed here. */
export async function reviewRankList(store: RankStore, id: string, action: unknown) {
  if (!isReviewAction(action)) return fail(400, "Unknown action.");
  const l = await store.listById(String(id));
  if (!l || l.kind !== "player" || l.status === "removed") return fail(404, "List not found.");
  return { ok: true as const, list: adminCard(await store.updateList(l.id, reviewPatch(action, l.status))) };
}
export { REVIEW_WHERE };

/**
 * A stat list next to the stats themselves, for an admin tuning them: each thing's stat value and where it ranks on
 * it, against where players rank it. Only things with votes are compared, each rank among those; the rest come last.
 * `gap` is statRank minus communityRank: above 0, players rate it higher than its stat does.
 */
export async function tuning(store: RankStore, slug: string) {
  const l = await store.listBySlug(String(slug));
  const key = l && l.status === "published" ? statOfList(l) : null;
  if (!l || !key) return fail(404, "That isn't a stat ranking.");
  const items = new Map(getCatalog(l.topicId!).map((i) => [i.id, i]));
  const all = ranked(await store.entries(l.id)).map((e) => ({ e, value: items.get(e.entitySlug ?? e.key)?.stats[key] ?? null }));
  const voted = all.filter((x) => x.e.ups + x.e.downs > 0);
  // Equal scores (or equal stats) share a rank: 1 + how many are strictly better. A tie is not a disagreement.
  const rankIn = (x: (typeof all)[number], better: (y: (typeof all)[number]) => boolean) => (voted.includes(x) ? 1 + voted.filter(better).length : null);
  const rows = all.map((x) => {
    const community = rankIn(x, (y) => y.e.score > x.e.score);
    const statRank = rankIn(x, (y) => (y.value ?? -1) > (x.value ?? -1));
    return { key: x.e.key, name: x.e.name, value: x.value, ups: x.e.ups, downs: x.e.downs, score: x.e.score, statRank, communityRank: community, gap: community && statRank ? statRank - community : null };
  });
  rows.sort((a, b) => (a.gap === null ? 1 : 0) - (b.gap === null ? 1 : 0) || Math.abs(b.gap ?? 0) - Math.abs(a.gap ?? 0) || (a.communityRank ?? 0) - (b.communityRank ?? 0));
  const def = statDef(key, l.topicId!);
  return { ok: true as const, list: card(l), stat: { key, label: def?.label ?? key, best: def?.best ?? key }, rows };
}

const cell = (v: unknown) => { const t = v == null ? "" : String(v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

/** Any published list as CSV, best first. A stat list adds the stat, its rank among voted things and the gap. */
export async function csv(store: RankStore, slug: string) {
  const l = await store.listBySlug(String(slug));
  if (!l || l.status === "removed") return fail(404, "List not found.");
  const stat = statOfList(l) ? await tuning(store, l.slug) : null;
  const extra = stat && stat.ok ? new Map(stat.rows.map((r) => [r.key, r])) : null;
  const head = ["rank", "name", "key", "ups", "downs", "score", ...(extra ? ["stat", "stat_rank", "gap"] : [])];
  const lines = ranked(await store.entries(l.id)).map((e, i) => {
    const x = extra?.get(e.key);
    return [i + 1, e.name, e.key, e.ups, e.downs, e.score.toFixed(4), ...(extra ? [x?.value, x?.statRank, x?.gap] : [])].map(cell).join(",");
  });
  return { ok: true as const, filename: `${l.slug}.csv`, csv: [head.join(","), ...lines].join("\n") + "\n" };
}
