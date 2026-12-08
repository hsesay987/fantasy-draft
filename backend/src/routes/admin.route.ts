import { Router } from "express";
import { getAdminStats } from "../controllers/admin.controller";
import {
  deleteFeedback,
  listFeedback,
} from "../controllers/feedback.controller";
import {
  removeCharacter,
  removeShow,
  setCharacterEligibility,
} from "../controllers/cartoon.controller";
import { adminRequired, authRequired } from "../middleware/auth";
import { parseRating, prismaRatingStore, recordAdminRating, reviewItems, setFlaggedById, setRetiredById } from "../services/triviaRatings.service";

import * as Staff from "../services/adminUsers.service";
import { prismaAdminStore as staff } from "../services/adminUsers.store";
import type { AuthedRequest } from "../middleware/auth";
import type { Response } from "express";
import prisma from "../lib/prisma";

const router = Router();

/** Send a service result: its error and status when it failed, the result itself when it worked. */
async function send(res: Response, run: () => Promise<{ ok: boolean; status?: number; error?: string }>) {
  try {
    const r = await run();
    if (r.ok === false) return res.status(r.status ?? 400).json({ error: r.error });
    res.json(r);
  } catch (e) {
    console.error("admin roles failed", e);
    res.status(500).json({ error: "Something went wrong on our side. Try again." });
  }
}

// All admin routes require authentication + admin flag
router.use(authRequired, adminRequired);

router.get("/stats", getAdminStats);
// Admins and owners. Every admin can see the list; only owners change it (the service checks).
router.get("/users", (req, res) => send(res, () => Staff.users(staff, req.query)));
// Removing players: any admin bans or unbans; only owners delete for good (the service checks).
router.post("/users/:id/ban", (req: AuthedRequest, res) => send(res, () => Staff.ban(staff, req.userId!, String(req.params.id), req.body?.reason)));
router.post("/users/:id/unban", (req: AuthedRequest, res) => send(res, () => Staff.unban(staff, req.userId!, String(req.params.id))));
router.post("/users/:id/erase", (req: AuthedRequest, res) => send(res, () => Staff.erase(staff, req.userId!, String(req.params.id), req.body?.confirm)));
router.get("/admins", (_req, res) => send(res, () => Staff.list(staff)));
router.get("/admins/log", (_req, res) => send(res, () => Staff.history(staff)));
router.post("/admins", (req: AuthedRequest, res) => send(res, () => Staff.grant(staff, req.userId!, req.body?.email, req.body?.role)));
router.post("/admins/:id/revoke", (req: AuthedRequest, res) => send(res, () => Staff.revoke(staff, req.userId!, String(req.params.id), req.body?.role)));
// Reports players made in online rooms. Open ones first; `all=1` includes resolved ones.
router.get("/reports", (req, res) => send(res, async () => {
  const where = req.query.all === "1" ? {} : { resolvedAt: null };
  const reports = await prisma.roomReport.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 });
  return { ok: true, reports };
}));
router.post("/reports/:id/resolve", (req, res) => send(res, async () => {
  const r = await prisma.roomReport.updateMany({ where: { id: String(req.params.id), resolvedAt: null }, data: { resolvedAt: new Date() } });
  return r.count ? { ok: true } : { ok: false, status: 404, error: "Report not found or already resolved." };
}));
router.get("/feedback", listFeedback);
router.delete("/feedback/:id", deleteFeedback);
router.patch(
  "/cartoons/characters/:id/eligibility",
  setCharacterEligibility
);
router.delete("/cartoons/characters/:id", removeCharacter);
router.delete("/cartoons/shows/:id", removeShow);

/** Trivia for review: players' votes next to the admin's own. Filter by topic, status or text; unrated items can be included. */
router.get("/trivia/review", async (req: any, res) => {
  const q = req.query;
  const status = ["retired", "flagged", "all"].includes(q.status) ? q.status : "active";
  const items = await reviewItems({
    kind: q.kind === "survey" ? "survey" : "category",
    sort: q.sort === "best" ? "best" : q.sort === "votes" ? "votes" : "worst",
    status, unrated: q.unrated === "1",
    pool: typeof q.pool === "string" && q.pool ? q.pool.slice(0, 40) : undefined,
    search: typeof q.search === "string" ? q.search.slice(0, 80) : undefined,
    limit: Math.min(200, Number(q.limit) || 100), adminId: req.userId,
  });
  res.json({ items });
});

/** The admin's own rating of a category, clue or survey. Marking the answer wrong takes the item out of play at once. */
router.post("/trivia/rate", async (req: any, res) => {
  const r = parseRating({ ...req.body, voter: "admin-placeholder" });
  if (!r) return res.status(400).json({ error: "Not a valid rating" });
  const { voter: _voter, ...rest } = r;
  res.json(await recordAdminRating(prismaRatingStore, req.userId, rest));
});

/** Mark an item for review (or clear the mark) without taking it out of play. */
router.post("/trivia/flag", async (req, res) => {
  const kind = req.body?.kind === "survey" ? "survey" : req.body?.kind === "category" ? "category" : null;
  if (!kind || typeof req.body?.id !== "string") return res.status(400).json({ error: "kind and id are required" });
  await setFlaggedById(kind, req.body.id, req.body.flagged === true);
  res.json({ ok: true });
});

/** Take an item out of play, or put it back. */
router.post("/trivia/retire", async (req, res) => {
  const kind = req.body?.kind === "survey" ? "survey" : req.body?.kind === "category" ? "category" : null;
  if (!kind || typeof req.body?.id !== "string") return res.status(400).json({ error: "kind and id are required" });
  await setRetiredById(kind, req.body.id, req.body.retired === true);
  res.json({ ok: true });
});

export default router;
