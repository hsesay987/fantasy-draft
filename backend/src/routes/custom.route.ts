// Custom mode: write your own version of a game, publish it, and let anyone play it.
import { Router, type Response } from "express";
import { publicFor } from "../lib/cacheHeaders";
import { memoByKey, memoFor } from "../lib/memo";
import { captureError } from "../lib/monitoring";
import { moderateCommunity as moderate } from "../lib/moderation";
import { rateLimit } from "../lib/rateLimit";
import { adminRequired, authOptional, authRequired, type AuthedRequest } from "../middleware/auth";
import * as C from "../services/customGames.service";
import { defaultClient } from "../services/judge.service";
import { checkQuestions } from "../services/questionCheck";
import { fillDraft, readFillRequest } from "../services/draftFill";
import { prismaCustomStore as store } from "../services/customGames.store";
import { uses } from "./usage.route";

const router = Router();
/** The AI question check, on the shared daily model budget. */
const check: C.Check = (kind, content) => checkQuestions(defaultClient(), kind, content);
const reads = rateLimit({ max: 120 });
const writes = rateLimit({ max: 30 });
const votes = rateLimit({ max: 40 });

/** Run a service call and send its result; service failures carry their own status and message. */
async function send(res: Response, where: string, run: () => Promise<{ ok: true } | C.Fail | object>) {
  try {
    const r = (await run()) as { ok?: boolean; status?: number; error?: string; errors?: string[] };
    if (r.ok === false) return res.status(r.status ?? 400).json({ error: r.error, errors: r.errors });
    res.json(r);
  } catch (e) {
    captureError(e, { where });
    res.status(500).json({ error: "Something went wrong on our side. Try again." });
  }
}

/**
 * Public lists, the same for everyone, kept in memory for a short while so a busy page doesn't read the database
 * on every visit. Anything that changes what is published clears them at once.
 */
const browseCopy = memoByKey((key) => C.browse(store, JSON.parse(key)), 30_000, { max: 200 });
const lineupCopy = memoFor(() => C.lineup(store), 60_000);
const featuredCopy = memoFor(() => C.featured(store), 60_000);
const freshLists = () => { browseCopy.clear(); lineupCopy.clear(); featuredCopy.clear(); };
/** Run a write, then forget the cached public lists so the change shows on the next read. */
const thenFresh = <T>(p: Promise<T>) => p.finally(freshLists);
const BROWSE_KEYS = ["kind", "sort", "q", "page", "mature"];
const browseKey = (query: Record<string, unknown>) => JSON.stringify(Object.fromEntries(BROWSE_KEYS.filter((k) => typeof query[k] === "string").map((k) => [k, query[k]])));

router.get("/", reads, publicFor(15), (req, res) => send(res, "custom_browse", () => browseCopy(browseKey(req.query as Record<string, unknown>))));
router.get("/mine", authRequired, (req: AuthedRequest, res) => send(res, "custom_mine", async () => ({ games: await C.mine(store, req.userId!) })));
router.get("/reported", authRequired, adminRequired, (_req, res) => send(res, "custom_reported", async () => ({ games: (await store.reported(1)).map((r) => ({ ...C.card(r), id: r.id, reports: r.reports })) })));
// Admin review: everything published, its labels, and the decisions on it.
router.get("/admin/review", authRequired, adminRequired, (req, res) => send(res, "custom_review_list", () => C.reviewList(store, req.query as Record<string, unknown>)));
router.get("/admin/open/:slug", authRequired, adminRequired, (req, res) => send(res, "custom_review_open", () => C.adminOpen(store, req.params.slug)));
router.post("/admin/:id/review", authRequired, adminRequired, (req, res) => send(res, "custom_review", () => thenFresh(C.review(store, req.params.id, req.body?.action))));
// The decks an admin added to the game. Before "/:slug": "featured" is a valid share code shape.
router.get("/lineup", reads, publicFor(60), (_req, res) => send(res, "custom_lineup", () => lineupCopy()));
router.get("/featured", reads, publicFor(60), (_req, res) => send(res, "custom_featured", () => featuredCopy()));
// authOptional: an author opens their own unpublished draft to keep editing it.
router.get("/:slug", reads, authOptional, (req: AuthedRequest, res) => send(res, "custom_open", () => C.open(store, req.params.slug, req.userId)));

/** Fill with AI: a draft pool for the editor from a theme. Costs one AI prompt from the player's daily allowance. */
const fills = rateLimit({ max: 10 });
router.post("/fill", fills, authRequired, uses("prompt"), (req, res) => send(res, "custom_fill", async () => {
  const r = readFillRequest(req.body);
  return r.ok ? fillDraft(defaultClient(), r) : r;
}));

router.post("/", writes, authRequired, uses("creation"), (req: AuthedRequest, res) => send(res, "custom_create", () => C.save(store, req.userId!, req.body)));
router.put("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_save", () => thenFresh(C.save(store, req.userId!, req.body, req.params.id, moderate, check))));
router.post("/:id/publish", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_publish", () => thenFresh(C.publish(store, moderate, req.userId!, req.params.id, req.body?.visibility, check))));
router.post("/:id/unpublish", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_unpublish", () => thenFresh(C.unpublish(store, req.userId!, req.params.id))));
router.delete("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_delete", () => thenFresh(C.remove(store, req.userId!, req.params.id))));
router.delete("/:id/admin", authRequired, adminRequired, (req: AuthedRequest, res) => send(res, "custom_admin_delete", () => thenFresh(C.remove(store, req.userId!, req.params.id, true))));

router.post("/:slug/play", votes, (req, res) => send(res, "custom_play", () => C.played(store, req.params.slug)));
// Votes and reports need an account, the same as rankings (one person, one vote).
router.post("/:slug/rate", votes, authRequired, (req: AuthedRequest, res) => send(res, "custom_rate", () => C.rate(store, req.params.slug, req.userId, req.body?.value)));
router.post("/:slug/report", votes, authRequired, (req: AuthedRequest, res) => send(res, "custom_report", () => C.report(store, req.params.slug, req.userId, req.body?.reason)));

export default router;
