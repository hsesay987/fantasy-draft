// Friends: requests by username, accept, decline or remove, and a leaderboard of you and your friends. Signed-in only.
import { Router, type Response } from "express";
import { captureError } from "../lib/monitoring";
import { rateLimit } from "../lib/rateLimit";
import { authRequired, type AuthedRequest } from "../middleware/auth";
import * as F from "../services/friends.service";
import { prismaFriendStore as store } from "../services/friends.store";

const router = Router();
const reads = rateLimit({ max: 120 });
const writes = rateLimit({ max: 40 });

async function send(res: Response, where: string, run: () => Promise<object>) {
  try {
    const r = (await run()) as { ok?: boolean; status?: number; error?: string };
    if (r.ok === false) return res.status(r.status ?? 400).json({ error: r.error });
    res.json(r);
  } catch (e) {
    captureError(e, { where });
    res.status(500).json({ error: "Something went wrong on our side. Try again." });
  }
}

router.get("/", reads, authRequired, (req: AuthedRequest, res) => send(res, "friends_list", () => F.list(store, req.userId!)));
router.get("/board", reads, authRequired, (req: AuthedRequest, res) => send(res, "friends_board", () => F.board(store, req.userId!, req.query.period, Date.now())));
router.post("/", writes, authRequired, (req: AuthedRequest, res) => send(res, "friends_ask", () => F.ask(store, req.userId!, req.body?.username, Date.now())));
router.post("/:id/accept", writes, authRequired, (req: AuthedRequest, res) => send(res, "friends_accept", () => F.accept(store, req.userId!, req.params.id, Date.now())));
router.delete("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "friends_remove", () => F.remove(store, req.userId!, req.params.id)));

export default router;
