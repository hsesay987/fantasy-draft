// src/routes/draft.route.ts
import { Router } from "express";
import { authOptional, authRequired, AuthedRequest } from "../middleware/auth";
import * as DraftController from "../controllers/draft.controller";
import * as draftService from "../services/draft.service";
import prisma from "../lib/prisma";
import { guestKey } from "../lib/guestKey";
import * as DraftStyleController from "../controllers/draftStyle.controller";

import { rateLimit } from "../lib/rateLimit";

const router = Router();
// New drafts write database rows: 60 a minute per IP.
const newDrafts = rateLimit({ max: 60 });

router.get("/", DraftController.listDrafts);
router.get("/my", authRequired, DraftController.getMyDrafts);
router.get("/styles", authOptional, DraftStyleController.listStyles);
router.get("/:id", DraftController.getDraft);
// use authOptional so Cartoon drafts can verify premium access when a token is sent
router.post("/", newDrafts, authOptional, DraftController.createDraft);
router.post("/styles", authRequired, DraftStyleController.createStyle);
router.post("/styles/:id/thumb", authOptional, DraftStyleController.thumbStyle);
router.post("/styles/:id/play", DraftStyleController.markPlayed);
router.patch("/:id", authOptional, DraftController.updatePick);
router.post("/:id/save", authOptional, async (req: AuthedRequest, res) => {
  try {
    const draftId = req.params.id;
    const userId = req.userId ?? null;

    const draft = await prisma.draft.findUnique({ where: { id: draftId } });
    if (!draft) return res.status(404).json({ error: "Draft not found" });

    if (draft.ownerId && draft.ownerId !== userId) {
      const rules = (draft.rules || {}) as any;
      const seatAssignments: string[] | undefined = rules.seatAssignments;
      const isOnlineParticipant =
        !!userId &&
        rules.online &&
        seatAssignments &&
        seatAssignments.length &&
        seatAssignments.includes(userId);
      if (!isOnlineParticipant) {
        return res
          .status(403)
          .json({ error: "Only the owner can save this draft" });
      }
    }

    // A guest who signs in keeps the drafts this browser made; nobody else can claim them.
    if (!draft.ownerId && userId && DraftController.madeByGuest(draft, guestKey(req.headers["x-guest-id"]))) {
      await prisma.draft.update({
        where: { id: draftId },
        data: { ownerId: userId },
      });
    }

    const updated = await draftService.saveDraftState(
      draftId,
      req.body.savedState || {},
      (req.body.status as any) || "saved"
    );

    res.json(updated);
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "Failed to save draft" });
  }
});
router.get("/:id/suggestions", DraftController.getDraftSuggestions);
router.get("/:id/score", DraftController.scoreDraft);
router.delete("/:id/picks/:slot", authOptional, DraftController.undoPick);
router.delete("/:id", authOptional, DraftController.cancelDraft);
router.post("/:id/vote", rateLimit({ max: 30 }), DraftController.voteDraft);

export default router;
