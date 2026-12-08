// Public profiles: GET /profiles/:username, anyone may read one.
import { Router } from "express";
import { rateLimit } from "../lib/rateLimit";
import { profileOf } from "../services/profile.service";
import { prismaProfileStore } from "../services/profile.store";
import { captureError } from "../lib/monitoring";

const router = Router();
router.get("/:username", rateLimit({ max: 120 }), async (req, res) => {
  try {
    const p = await profileOf(prismaProfileStore, req.params.username);
    if (!p) return res.status(404).json({ error: "No player by that name" });
    res.json(p);
  } catch (e) {
    captureError(e, { where: "profile" });
    res.status(500).json({ error: "Couldn't load that profile" });
  }
});
export default router;
