// Squads (friend groups) and their game nights. Signed-in players only; the invite preview is open so a link can show
// the squad's name before someone signs in.
import { Router, type Response } from "express";
import { captureError } from "../lib/monitoring";
import { moderate } from "../lib/moderation";
import { rateLimit } from "../lib/rateLimit";
import { authRequired, type AuthedRequest } from "../middleware/auth";
import * as F from "../services/friends.service";
import { prismaFriendStore as friends } from "../services/friends.store";
import * as G from "../services/groups.service";
import { prismaGroupStore as store } from "../services/groups.store";
import { getRoom } from "../services/playRooms";

const router = Router();
const reads = rateLimit({ max: 120 });
const writes = rateLimit({ max: 40 });
const alive = (code: string) => !!getRoom(code);

async function send(res: Response, where: string, run: () => Promise<{ ok: true } | G.Fail | object>) {
  try {
    const r = (await run()) as { ok?: boolean; status?: number; error?: string };
    if (r.ok === false) return res.status(r.status ?? 400).json({ error: r.error });
    res.json(r);
  } catch (e) {
    captureError(e, { where });
    res.status(500).json({ error: "Something went wrong on our side. Try again." });
  }
}

router.get("/invite/:code", reads, (req, res) => send(res, "group_preview", () => G.preview(store, req.params.code)));
router.post("/invite/:code", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_join", () => G.join(store, req.userId!, req.params.code)));

router.get("/", reads, authRequired, (req: AuthedRequest, res) => send(res, "group_list", () => G.listMine(store, req.userId!)));
router.post("/", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_create", () => G.create(store, moderate, req.userId!, req.body?.name)));
router.get("/:id/board", reads, authRequired, (req: AuthedRequest, res) => send(res, "group_board", () => G.board(store, req.userId!, req.params.id, req.query.period, Date.now())));
router.get("/:id", reads, authRequired, (req: AuthedRequest, res) => send(res, "group_view", () => G.view(store, req.userId!, req.params.id, Date.now(), alive)));
router.patch("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_rename", () => G.rename(store, moderate, req.userId!, req.params.id, req.body?.name)));
router.delete("/:id", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_delete", () => G.deleteGroup(store, req.userId!, req.params.id)));
router.post("/:id/invite", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_invite", () => G.newInvite(store, req.userId!, req.params.id)));
router.post("/:id/leave", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_leave", () => G.leave(store, req.userId!, req.params.id)));
router.post("/:id/remove", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_remove", () => G.removeMember(store, req.userId!, req.params.id, req.body?.key)));
router.get("/:id/addable", reads, authRequired, (req: AuthedRequest, res) =>
  send(res, "group_addable", async () => G.addable(store, req.userId!, req.params.id, await F.accepted(friends, req.userId!))));
router.post("/:id/add", writes, authRequired, (req: AuthedRequest, res) =>
  send(res, "group_add", async () => G.addFriend(store, req.userId!, req.params.id, (await F.accepted(friends, req.userId!)).find((f) => f.id === req.body?.id) ?? null)));
router.post("/:id/room", writes, authRequired, (req: AuthedRequest, res) => send(res, "group_room", () => G.openGroupRoom(store, req.userId!, req.params.id, req.body?.code, Date.now(), alive)));
router.post("/:id/nights", writes, authRequired, (req: AuthedRequest, res) => send(res, "night_plan", () => G.planNight(store, moderate, req.userId!, req.params.id, req.body)));

router.put("/nights/:nightId", writes, authRequired, (req: AuthedRequest, res) => send(res, "night_edit", () => G.editNight(store, moderate, req.userId!, req.params.nightId, req.body)));
router.delete("/nights/:nightId", writes, authRequired, (req: AuthedRequest, res) => send(res, "night_cancel", () => G.cancelNight(store, req.userId!, req.params.nightId)));
router.post("/nights/:nightId/rsvp", writes, authRequired, (req: AuthedRequest, res) => send(res, "night_rsvp", () => G.rsvp(store, req.userId!, req.params.nightId, req.body?.answer, Date.now())));
router.post("/nights/:nightId/room", writes, authRequired, (req: AuthedRequest, res) => send(res, "night_room", () => G.openRoom(store, req.userId!, req.params.nightId, req.body?.code, Date.now(), alive)));

export default router;
