// Usage caps: what this player has left today, and taking one use before a game, prompt or retry starts.
import { Router, type Response, type NextFunction } from "express";
import type { AuthedRequest } from "../middleware/auth";
import { capMessage, consume, isUsageKind, subjectOf, usageOf } from "../services/usage.service";
import { prismaUsageStore, tierForUser } from "../services/usage.store";
import { captureError } from "../lib/monitoring";
import type { UsageKind } from "../shared/topicDraft/plans";

const router = Router();
const guestOf = (req: AuthedRequest) => req.body?.guestId ?? req.query.guestId ?? req.headers["x-guest-id"];

router.get("/", async (req: AuthedRequest, res) => {
  const tier = await tierForUser(req.userId);
  const subject = subjectOf(req.userId, guestOf(req), req.ip);
  res.json({ tier, usage: await usageOf(prismaUsageStore, subject, tier) });
});

router.post("/:kind", async (req: AuthedRequest, res) => {
  if (!isUsageKind(req.params.kind)) return res.status(400).json({ error: "Unknown kind" });
  const tier = await tierForUser(req.userId);
  const v = await consume(prismaUsageStore, subjectOf(req.userId, guestOf(req), req.ip), tier, req.params.kind);
  res.status(v.ok ? 200 : 402).json(v.ok ? v : { ...v, error: capMessage(v) });
});

/**
 * Middleware that takes one use of `kind` before a route runs, and answers 402 with the reason when the cap is reached.
 * A counting failure (database down) lets the request through: a cap is never worth a broken game.
 */
export const uses = (kind: UsageKind) => async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const tier = await tierForUser(req.userId);
    const v = await consume(prismaUsageStore, subjectOf(req.userId, guestOf(req), req.ip), tier, kind);
    if (!v.ok) return res.status(402).json({ ...v, error: capMessage(v) });
  } catch (e) {
    captureError(e, { where: `usage_${kind}` });
  }
  next();
};

export default router;
