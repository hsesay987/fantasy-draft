// Signed-in players' game history: games report when they finish, the stats page reads the totals.
import { Router } from "express";
import { authRequired, type AuthedRequest } from "../middleware/auth";
import { rateLimit } from "../lib/rateLimit";
import { cleanStat, recordStat, statsFor } from "../services/gameStats.service";

const router = Router();
router.post("/", rateLimit({ max: 60 }), authRequired, async (req: AuthedRequest, res) => {
  const s = cleanStat(req.body);
  if (!s) return res.status(400).json({ error: "Invalid stat" });
  await recordStat(req.userId!, s);
  res.json({ ok: true });
});
router.get("/me", authRequired, async (req: AuthedRequest, res) => res.json(await statsFor(req.userId!)));
export default router;
