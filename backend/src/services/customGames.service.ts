// Custom mode: players write their own version of a game, publish it, and others play, rate and report it.
// The rules for what a game may hold live in the shared module (the browser editor uses the same ones); this
// file adds ownership, publishing, listing and the counters. All storage goes through `CustomStore`, so the
// logic is tested without a database.
import crypto from "crypto";
import { checkCustom, customSummary, customText, type CustomGameData, type CustomKind, CUSTOM_KINDS, IN_GAME_KINDS, ROOM_DECK_KINDS } from "../shared/topicDraft/custom";
import type { Moderation } from "../lib/moderation";
import type { AiFlag } from "./questionCheck";
import { HIDDEN, isReviewAction, matureFrom, reviewFilter, reviewPatch, type ReviewFilter } from "./review";

export type Row = {
  id: string; slug: string; authorId: string; authorName: string | null; /** The author's username, for a link to their profile. */ authorUsername?: string | null; kind: string; title: string; description: string; content: unknown;
  status: string; visibility: string; plays: number; likes: number; dislikes: number; reports: number; updatedAt: Date; publishedAt: Date | null;
  mature: boolean; matureSource: string | null; reviewedAt: Date | null;
  /** When an admin added it to the game as a "Community pick"; null when it isn't in the game. */
  featuredAt: Date | null;
  /** The AI question check: its flags (null until it has run), how many, and when it ran. */
  aiFlags: AiFlag[] | null; aiFlagCount: number; aiCheckedAt: Date | null;
  /** The internal tag: "community" for a player's creation (shows the Community badge), "official" once an admin says so. */
  source: string;
  /** When an admin pre-approved it for tournament lineups; any change to it, an 18+ label, hiding or unpublishing clears it. */
  preApprovedAt: Date | null;
};
export type Sort = "popular" | "new" | "top";
export type ListQuery = { kind?: CustomKind; sort: Sort; q?: string; skip: number; take: number; mature: boolean };

export { REVIEW_WHERE } from "./review";

export interface CustomStore {
  create(row: Pick<Row, "slug" | "authorId" | "kind" | "title" | "description" | "content">): Promise<Row>;
  update(id: string, patch: Partial<Pick<Row, "kind" | "title" | "description" | "content" | "status" | "visibility" | "publishedAt" | "mature" | "matureSource" | "reviewedAt" | "reports" | "featuredAt" | "aiFlags" | "aiFlagCount" | "aiCheckedAt" | "source" | "preApprovedAt">>): Promise<Row>;
  byId(id: string): Promise<Row | null>;
  bySlug(slug: string): Promise<Row | null>;
  byAuthor(authorId: string): Promise<Row[]>;
  countByAuthor(authorId: string): Promise<number>;
  list(q: ListQuery & { hideReportedAt: number }): Promise<Row[]>;
  addPlay(id: string): Promise<void>;
  /** Save one voter's thumb and return the game's new totals. */
  rate(id: string, voter: string, value: 1 | -1): Promise<{ likes: number; dislikes: number }>;
  /** Save one reporter's report; false when they already reported this game. */
  report(id: string, reporter: string, reason: string): Promise<boolean>;
  reported(min: number): Promise<Row[]>;
  /** Work for the admin review page, newest change first, at most `take`. */
  review(q: { filter: ReviewFilter; kind?: CustomKind; take: number }): Promise<Row[]>;
  /** Live games the AI check flagged that no admin has looked at since, newest change first. */
  flagged(): Promise<Row[]>;
  /** Published, non-mature games an admin added to the game, newest pick first. */
  featured(): Promise<Row[]>;
  lineup(): Promise<Row[]>;
}

export const MAX_PER_AUTHOR = 40;
/** A game with this many reports drops out of the listings until an admin looks at it. Its link still opens. */
export const HIDE_AT_REPORTS = 5;
export const PAGE = 24;

export type Fail = { ok: false; status: number; error: string; errors?: string[] };
const fail = (status: number, error: string, errors?: string[]): Fail => ({ ok: false, status, error, errors });

/** What everyone may see of a game. `content` only goes out with a single game, never in a list. */
export function card(r: Row) {
  return {
    slug: r.slug, kind: r.kind, title: r.title, description: r.description, author: r.authorName ?? "A player", authorUsername: r.authorUsername ?? null,
    summary: customSummary({ kind: r.kind as CustomKind, content: r.content as never }),
    plays: r.plays, likes: r.likes, dislikes: r.dislikes, status: r.status, visibility: r.visibility, mature: r.mature, featured: !!r.featuredAt, source: r.source, preApproved: !!r.preApprovedAt,
    updatedAt: r.updatedAt.toISOString(), publishedAt: r.publishedAt?.toISOString() ?? null,
  };
}
export type Card = ReturnType<typeof card>;

const newSlug = () => Array.from(crypto.randomBytes(8), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
const VOTER = /^[A-Za-z0-9_-]{8,64}$/;


/** Create a draft, or save changes to one. An unfinished draft may be saved; it is checked fully on publish. */
/** The AI question check (see questionCheck.ts): flags, [] when fine, null when it could not run. */
export type Check = (kind: string, content: unknown) => Promise<AiFlag[] | null>;

const running = new Set<Promise<void>>();
/** Tests wait for the background checks to finish. */
export async function settled() { while (running.size) await Promise.all([...running]); }

/**
 * Check a live game's questions in the background, so publishing never waits on a model. A result is kept only if the
 * game still has the content that was checked; a failed check leaves no trace.
 */
function aiReview(store: CustomStore, id: string, kind: string, content: unknown, check: Check) {
  const job = (async () => {
    const flags = await check(kind, content);
    if (!flags) return;
    const now = await store.byId(id);
    if (!now || JSON.stringify(now.content) !== JSON.stringify(content)) return;
    await store.update(id, { aiFlags: flags, aiFlagCount: flags.length, aiCheckedAt: new Date() });
  })().catch(() => {});
  running.add(job);
  void job.finally(() => running.delete(job));
}

export async function save(store: CustomStore, authorId: string, input: any, id?: string, moderate?: (t: unknown[]) => Promise<Moderation>, check?: Check): Promise<{ ok: true; game: Card & { id: string; content: unknown; errors?: string[] } } | Fail> {
  const checked = checkCustom(input);
  const problems = checked.ok === false ? checked.errors : null;
  // Keep an author's unfinished work: store what they sent, bounded, and report the problems alongside it.
  const raw = JSON.stringify(input?.content ?? {});
  if (raw.length > 200_000) return fail(413, "That game is too big to save.");
  const data: CustomGameData = checked.ok === true ? checked.data : { kind: input?.kind, title: String(input?.title ?? "").slice(0, 60) || "Untitled", description: String(input?.description ?? "").slice(0, 240), content: JSON.parse(raw) };
  if (!CUSTOM_KINDS.some((k) => k.kind === data.kind)) return fail(400, "Choose what kind of game this is.");
  let row: Row;
  if (id) {
    const existing = await store.byId(id);
    if (!existing || existing.authorId !== authorId || existing.status === "removed") return fail(404, "Game not found.");
    const live = existing.status === "published" || existing.status === "hidden";
    // A published game must stay valid: nobody should open a link to a broken game.
    if (live && problems) return fail(400, "Fix these before saving a published game.", problems);
    // A published game is live in rooms and on its page, so an edit is checked like a publish.
    let filter: boolean | undefined;
    if (live && checked.ok === true && moderate) {
      const mod = await moderate(customText(checked.data));
      if (!mod.ok) return fail(400, mod.reason ?? "That text isn't allowed.");
      filter = !!mod.mature;
    }
    // A change to live work goes back on the admin's review list, and out of the game until an admin adds it again.
    row = await store.update(id, { kind: data.kind, title: data.title, description: data.description, content: data.content, ...matureFrom(existing, input?.mature, filter), ...(live ? { reviewedAt: null, featuredAt: null, preApprovedAt: null, aiFlags: null, aiFlagCount: 0, aiCheckedAt: null } : {}) });
    if (live && check) aiReview(store, row.id, row.kind, row.content, check);
  } else {
    if ((await store.countByAuthor(authorId)) >= MAX_PER_AUTHOR) return fail(400, `You can keep up to ${MAX_PER_AUTHOR} custom games. Delete one to make another.`);
    row = await store.create({ slug: newSlug(), authorId, kind: data.kind, title: data.title, description: data.description, content: data.content });
    if (input?.mature === true) row = await store.update(row.id, matureFrom(null, true, undefined));
  }
  return { ok: true, game: { ...card(row), id: row.id, content: row.content, ...(problems ? { errors: problems } : {}) } };
}

export async function publish(store: CustomStore, moderate: (t: unknown[]) => Promise<Moderation>, authorId: string, id: string, visibility: unknown, check?: Check): Promise<{ ok: true; game: Card } | Fail> {
  const row = await store.byId(id);
  if (!row || row.authorId !== authorId || row.status === "removed") return fail(404, "Game not found.");
  if (row.status === "hidden") return fail(403, HIDDEN);
  const checked = checkCustom({ kind: row.kind, title: row.title, description: row.description, content: row.content });
  if (checked.ok === false) return fail(400, "Fix these before publishing.", checked.errors);
  const mod = await moderate(customText(checked.data));
  if (!mod.ok) return fail(400, mod.reason ?? "That text isn't allowed.");
  const out = await store.update(id, {
    status: "published", visibility: visibility === "unlisted" ? "unlisted" : "public", publishedAt: row.publishedAt ?? new Date(), content: checked.data.content, title: checked.data.title, description: checked.data.description,
    ...matureFrom(row, undefined, !!mod.mature), reviewedAt: row.status === "published" ? row.reviewedAt : null,
  });
  if (check) aiReview(store, id, out.kind, out.content, check);
  return { ok: true, game: card(out) };
}

export async function unpublish(store: CustomStore, authorId: string, id: string): Promise<{ ok: true; game: Card } | Fail> {
  const row = await store.byId(id);
  if (!row || row.authorId !== authorId || row.status === "removed") return fail(404, "Game not found.");
  if (row.status === "hidden") return fail(403, HIDDEN);
  return { ok: true, game: card(await store.update(id, { status: "draft", featuredAt: null, preApprovedAt: null })) };
}

/** The author deletes their game. The row is kept as "removed" so its reports and link history are not lost. */
export async function remove(store: CustomStore, authorId: string, id: string, admin = false): Promise<{ ok: true } | Fail> {
  const row = await store.byId(id);
  if (!row || (!admin && row.authorId !== authorId)) return fail(404, "Game not found.");
  await store.update(id, { status: "removed", featuredAt: null, preApprovedAt: null });
  return { ok: true };
}

export async function mine(store: CustomStore, authorId: string) {
  return (await store.byAuthor(authorId)).filter((r) => r.status !== "removed").map((r) => ({ ...card(r), id: r.id }));
}

/** One game with its content. Drafts and hidden games open only for their author; removed games open for nobody. */
export async function open(store: CustomStore, slug: string, viewerId?: string): Promise<{ ok: true; game: Card & { content: unknown; mine: boolean; id?: string; matureSource?: string | null } } | Fail> {
  const row = await store.bySlug(String(slug).toLowerCase().slice(0, 16));
  const own = !!row && row.authorId === viewerId;
  if (!row || row.status === "removed" || (row.status !== "published" && !own)) return fail(404, "That game isn't available. It may have been unpublished.");
  // Say Less words are secret: only the author gets them; the room deals them from the server.
  const content = row.kind === "sayless" && !own ? { words: [] } : row.content;
  // The author also sees who set the mature label, so their editor's tick shows only their own choice.
  return { ok: true, game: { ...card(row), content, mine: own, ...(own ? { id: row.id, matureSource: row.matureSource } : {}) } };
}

export function parseList(query: Record<string, unknown>): ListQuery {
  const kind = CUSTOM_KINDS.some((k) => k.kind === String(query.kind)) ? (String(query.kind) as CustomKind) : undefined;
  const sort: Sort = query.sort === "new" || query.sort === "top" ? query.sort : "popular";
  const q = String(query.q ?? "").replace(/[%_\\]/g, " ").trim().slice(0, 40) || undefined;
  const page = Math.max(0, Math.min(50, Math.floor(Number(query.page) || 0)));
  return { kind, sort, q, skip: page * PAGE, take: PAGE + 1, mature: query.mature === "1" || query.mature === "true" };
}
export async function browse(store: CustomStore, query: Record<string, unknown>) {
  const rows = await store.list({ ...parseList(query), hideReportedAt: HIDE_AT_REPORTS });
  return { games: rows.slice(0, PAGE).map(card), more: rows.length > PAGE };
}

export async function played(store: CustomStore, slug: string): Promise<{ ok: true } | Fail> {
  const row = await store.bySlug(slug);
  if (!row || row.status !== "published") return fail(404, "Game not found.");
  await store.addPlay(row.id);
  return { ok: true };
}

export async function rate(store: CustomStore, slug: string, voter: unknown, value: unknown): Promise<{ ok: true; likes: number; dislikes: number } | Fail> {
  if (typeof voter !== "string" || !VOTER.test(voter) || (value !== 1 && value !== -1)) return fail(400, "Not a valid rating.");
  const row = await store.bySlug(slug);
  if (!row || row.status !== "published") return fail(404, "Game not found.");
  return { ok: true, ...(await store.rate(row.id, voter, value)) };
}

export const REPORT_REASONS = ["offensive", "wrong", "spam", "copied", "other"] as const;
export async function report(store: CustomStore, slug: string, reporter: unknown, reason: unknown): Promise<{ ok: true } | Fail> {
  if (typeof reporter !== "string" || !VOTER.test(reporter) || !REPORT_REASONS.includes(reason as never)) return fail(400, "Not a valid report.");
  const row = await store.bySlug(slug);
  if (!row || row.status !== "published") return fail(404, "Game not found.");
  await store.report(row.id, reporter, reason as string);
  return { ok: true };
}

/** The admin's view of one game: id, counters and labels, never the full content (that is adminOpen). */
export function adminCard(r: Row) {
  return { ...card(r), id: r.id, reports: r.reports, matureSource: r.matureSource, reviewedAt: r.reviewedAt?.toISOString() ?? null, featuredAt: r.featuredAt?.toISOString() ?? null, aiFlags: r.aiFlags ?? null, aiCheckedAt: r.aiCheckedAt?.toISOString() ?? null };
}
export type AdminCard = ReturnType<typeof adminCard>;

export async function reviewList(store: CustomStore, query: Record<string, unknown>) {
  const kind = CUSTOM_KINDS.some((k) => k.kind === String(query.kind)) ? (String(query.kind) as CustomKind) : undefined;
  // "In the game" is a games-only list; the other filters are shared with ranked lists.
  if (query.filter === "flagged") return { games: (await store.flagged()).filter((r) => !kind || r.kind === kind).map(adminCard) };
  if (query.filter === "featured") return { games: (await store.featured()).filter((r) => !kind || r.kind === kind).map(adminCard) };
  return { games: (await store.review({ filter: reviewFilter(query.filter), kind, take: 100 })).map(adminCard) };
}

/** An admin opens any game in full, Say Less words and drafts included. */
export async function adminOpen(store: CustomStore, slug: string): Promise<{ ok: true; game: AdminCard & { content: unknown } } | Fail> {
  const row = await store.bySlug(String(slug).toLowerCase().slice(0, 16));
  if (!row) return fail(404, "Game not found.");
  return { ok: true, game: { ...adminCard(row), content: row.content } };
}

/** An admin's decision on one game. Every decision counts as a review. Approving a hidden game puts it back up. */
export async function review(store: CustomStore, id: string, action: unknown): Promise<{ ok: true; game: AdminCard } | Fail> {
  const inGame = action === "feature" || action === "unfeature";
  const tag = action === "official" || action === "community";
  const lineup = action === "preapprove" || action === "unpreapprove";
  if (!inGame && !tag && !lineup && !isReviewAction(action)) return fail(400, "Unknown action.");
  const row = await store.byId(String(id));
  if (!row || row.status === "removed") return fail(404, "Game not found.");
  if (action === "feature") {
    if (!IN_GAME_KINDS.includes(row.kind as CustomKind)) return fail(400, "The game has no list this kind can join.");
    if (row.status !== "published" || row.mature) return fail(400, "Only a published deck that isn't 18+ can go in the game.");
    return { ok: true, game: adminCard(await store.update(row.id, { featuredAt: new Date(), reviewedAt: new Date() })) };
  }
  if (action === "preapprove") {
    if (!ROOM_DECK_KINDS.includes(row.kind as CustomKind)) return fail(400, "Only decks a party room plays can go in a lineup.");
    if (row.status !== "published" || row.mature) return fail(400, "Only a published deck that isn't 18+ can be pre-approved.");
    return { ok: true, game: adminCard(await store.update(row.id, { preApprovedAt: new Date(), reviewedAt: new Date() })) };
  }
  if (action === "unpreapprove") return { ok: true, game: adminCard(await store.update(row.id, { preApprovedAt: null })) };
  if (tag) return { ok: true, game: adminCard(await store.update(row.id, { source: action })) };
  if (action === "unfeature") return { ok: true, game: adminCard(await store.update(row.id, { featuredAt: null, reviewedAt: new Date() })) };
  const patch = reviewPatch(action, row.status);
  // The game shows its picks to everyone, so an 18+ label, hiding or removing takes a deck out of it.
  const out = action === "mature" || action === "hide" || action === "remove" ? { ...patch, featuredAt: null, preApprovedAt: null } : patch;
  return { ok: true, game: adminCard(await store.update(row.id, out)) };
}

/** Decks a host can put in a tournament lineup: pre-approved ones and those already in the game, published and not 18+. */
export async function lineup(store: CustomStore) {
  return { games: (await store.lineup()).filter((r) => ROOM_DECK_KINDS.includes(r.kind as CustomKind)).map(card) };
}

/**
 * What the game itself shows as "Community picks". Party decks are loaded by the server when a room plays them, so
 * only draft missions carry their content here: the setup screen joins them to their topic's missions.
 */
export async function featured(store: CustomStore) {
  return {
    games: (await store.featured()).flatMap((r) => {
      const c = card(r);
      if (r.kind !== "criteria") return [c];
      const checked = checkCustom({ kind: r.kind, title: r.title, description: r.description, content: r.content });
      return checked.ok ? [{ ...c, content: checked.data.content }] : [];
    }),
  };
}
