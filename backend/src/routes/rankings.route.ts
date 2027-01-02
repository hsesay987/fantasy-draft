// Community rankings: anyone can read them; voting, writing lists and reporting need an account.
import { Router, type Response } from "express";
import { publicFor } from "../lib/cacheHeaders";
import { memoByKey, memoFor } from "../lib/memo";
import { captureError } from "../lib/monitoring";
import { moderateCommunity as moderate } from "../lib/moderation";
import { rateLimit } from "../lib/rateLimit";
import { adminRequired, authOptional, authRequired, type AuthedRequest } from "../middleware/auth";
import * as R from "../services/rankings.service";
import { prismaRankStore as store } from "../services/rankings.store";
import * as T from "../services/statTuning.service";
import { prismaStatStore as stats } from "../services/statTuning.store";
import { getCatalog } from "../shared/topicDraft/catalogs";
import { uses } from "./usage.route";

const router = Router();
const reads = rateLimit({ max: 120 });
const writes = rateLimit({ max: 30 });
const votes = rateLimit({ max: 120 });

async function send(res: Response, where: string, run: () => Promise<object>) {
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
 * The hub (six list reads) and the approved stat changes are the same for everyone, so a copy is kept in memory
 * for a short while. Publishing, removing or reviewing a list clears the hub; approving or undoing a stat clears the stats.
 */
const hubCopy = memoByKey((mature) => R.hub(store, mature === "1"), 60_000, { max: 2 });
const statsCopy = memoFor(() => T.publicList(stats), 5 * 60_000);
const thenFreshHub = <T>(p: Promise<T>) => p.finally(() => hubCopy.clear());
const thenFreshStats = <T>(p: Promise<T>) => p.finally(() => statsCopy.clear());

router.get("/", reads, publicFor(15), (req, res) => send(res, "rank_hub", () => hubCopy(req.query.mature === "1" ? "1" : "0")));
router.get("/admin/review", authRequired, adminRequired, (req, res) => send(res, "rank_review_list", () => R.reviewLists(store, req.query as Record<string, unknown>)));
router.post("/admin/:id/review", authRequired, adminRequired, (req, res) => send(res, "rank_review", () => thenFreshHub(R.reviewRankList(store, req.params.id, req.body?.action))));
// Admin data: a stat list next to the stats, and any list as a CSV download.
router.get("/admin/tuning/:slug", authRequired, adminRequired, (req, res) => send(res, "rank_tuning", () => T.tuningView(store, stats, req.params.slug)));
// An admin approves a new number for a thing's stat (live in every game), or puts it back; every change is logged.
router.post("/admin/tuning/:slug/approve", authRequired, adminRequired, (req: AuthedRequest, res) => send(res, "stat_approve", () => thenFreshStats(T.approve(store, stats, req.params.slug, req.body?.key, req.body?.value, req.userId!))));
router.post("/admin/tuning/:slug/undo", authRequired, adminRequired, (req: AuthedRequest, res) => send(res, "stat_undo", () => thenFreshStats(T.undo(store, stats, req.params.slug, req.body?.key, req.userId!))));
router.get("/admin/stat-changes", authRequired, adminRequired, (_req, res) => send(res, "stat_history", () => T.history(stats)));
router.get("/admin/csv/:slug", authRequired, adminRequired, async (req, res) => {
  try {
    const r = await R.csv(store, req.params.slug);
    if (r.ok === false) return res.status(r.status).json({ error: r.error });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${r.filename}"`);
    res.send(r.csv);
  } catch (e) {
    captureError(e, { where: "rank_csv" });
    res.status(500).json({ error: "Something went wrong on our side. Try again." });
  }
});
/** Approved stat changes, for games the browser runs itself. Public: they're the numbers every game uses. */
router.get("/stat-overrides", reads, publicFor(60), (_req, res) => send(res, "stat_overrides", () => statsCopy()));
router.get("/mine", authRequired, (req: AuthedRequest, res) => send(res, "rank_mine", async () => ({ ok: true, lists: await R.mineLists(store, req.userId!) })));
/** Things in a topic, for the list builder's search: at most 20, by name. */
router.get("/entities", reads, publicFor(3600), (req, res) => send(res, "rank_entities", async () => {
  const q = String(req.query.q ?? "").toLowerCase().trim();
  const items = getCatalog(String(req.query.topic ?? "")).filter((i) => !q || i.name.toLowerCase().includes(q)).slice(0, 20);
  return { ok: true, items: items.map((i) => ({ topicId: String(req.query.topic), entitySlug: i.id, name: i.name, imageQuery: i.q ?? null })) };
}));
router.get("/:slug", reads, authOptional, (req: AuthedRequest, res) => send(res, "rank_open", () => R.open(store, req.params.slug, req.userId)));

router.post("/entries/:id/vote", votes, authRequired, (req: AuthedRequest, res) => send(res, "rank_vote", () => R.vote(store, req.params.id, req.userId!, req.body?.value)));
router.post("/", writes, authRequired, uses("creation"), (req: AuthedRequest, res) => send(res, "rank_create", () => R.saveList(store, req.userId!, req.body)));
router.put("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "rank_save", () => thenFreshHub(R.saveList(store, req.userId!, req.body, req.params.id, moderate))));
router.post("/:id/publish", writes, authRequired, (req: AuthedRequest, res) => send(res, "rank_publish", () => thenFreshHub(R.publishList(store, moderate, req.userId!, req.params.id))));
router.post("/:id/unpublish", writes, authRequired, (req: AuthedRequest, res) => send(res, "rank_unpublish", () => thenFreshHub(R.unpublishList(store, req.userId!, req.params.id))));
router.delete("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "rank_delete", () => thenFreshHub(R.removeList(store, req.userId!, req.params.id))));
router.delete("/:id/admin", authRequired, adminRequired, (req: AuthedRequest, res) => send(res, "rank_admin_delete", () => thenFreshHub(R.removeList(store, req.userId!, req.params.id, true))));
router.post("/:slug/report", writes, authRequired, (req: AuthedRequest, res) => send(res, "rank_report", () => R.reportList(store, req.params.slug, req.userId!, req.body?.reason)));

export default router;
