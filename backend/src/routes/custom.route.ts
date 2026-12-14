// Custom mode: write your own version of a game, publish it, and let anyone play it.
import { Router, type Response } from "express";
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

router.get("/", reads, (req, res) => send(res, "custom_browse", () => C.browse(store, req.query as Record<string, unknown>)));
router.get("/mine", authRequired, (req: AuthedRequest, res) => send(res, "custom_mine", async () => ({ games: await C.mine(store, req.userId!) })));
router.get("/reported", authRequired, adminRequired, (_req, res) => send(res, "custom_reported", async () => ({ games: (await store.reported(1)).map((r) => ({ ...C.card(r), id: r.id, reports: r.reports })) })));
// Admin review: everything published, its labels, and the decisions on it.
router.get("/admin/review", authRequired, adminRequired, (req, res) => send(res, "custom_review_list", () => C.reviewList(store, req.query as Record<string, unknown>)));
router.get("/admin/open/:slug", authRequired, adminRequired, (req, res) => send(res, "custom_review_open", () => C.adminOpen(store, req.params.slug)));
router.post("/admin/:id/review", authRequired, adminRequired, (req, res) => send(res, "custom_review", () => C.review(store, req.params.id, req.body?.action)));
// The decks an admin added to the game. Before "/:slug": "featured" is a valid share code shape.
router.get("/lineup", reads, (_req, res) => send(res, "custom_lineup", () => C.lineup(store)));
router.get("/featured", reads, (_req, res) => send(res, "custom_featured", () => C.featured(store)));
// authOptional: an author opens their own unpublished draft to keep editing it.
router.get("/:slug", reads, authOptional, (req: AuthedRequest, res) => send(res, "custom_open", () => C.open(store, req.params.slug, req.userId)));

/** Fill with AI: a draft pool for the editor from a theme. Costs one AI prompt from the player's daily allowance. */
const fills = rateLimit({ max: 10 });
router.post("/fill", fills, authRequired, uses("prompt"), (req, res) => send(res, "custom_fill", async () => {
  const r = readFillRequest(req.body);
  return r.ok ? fillDraft(defaultClient(), r) : r;
}));

router.post("/", writes, authRequired, uses("creation"), (req: AuthedRequest, res) => send(res, "custom_create", () => C.save(store, req.userId!, req.body)));
router.put("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_save", () => C.save(store, req.userId!, req.body, req.params.id, moderate, check)));
router.post("/:id/publish", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_publish", () => C.publish(store, moderate, req.userId!, req.params.id, req.body?.visibility, check)));
router.post("/:id/unpublish", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_unpublish", () => C.unpublish(store, req.userId!, req.params.id)));
router.delete("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "custom_delete", () => C.remove(store, req.userId!, req.params.id)));
router.delete("/:id/admin", authRequired, adminRequired, (req: AuthedRequest, res) => send(res, "custom_admin_delete", () => C.remove(store, req.userId!, req.params.id, true)));

router.post("/:slug/play", votes, (req, res) => send(res, "custom_play", () => C.played(store, req.params.slug)));
// Votes and reports need an account, the same as rankings (one person, one vote).
router.post("/:slug/rate", votes, authRequired, (req: AuthedRequest, res) => send(res, "custom_rate", () => C.rate(store, req.params.slug, req.userId, req.body?.value)));
router.post("/:slug/report", votes, authRequired, (req: AuthedRequest, res) => send(res, "custom_report", () => C.report(store, req.params.slug, req.userId, req.body?.reason)));

export default router;
