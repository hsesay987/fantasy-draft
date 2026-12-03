import { Router } from "express";
import { submitFeedback } from "../controllers/feedback.controller";
import { rateLimit } from "../lib/rateLimit";
import { requireTurnstile } from "../lib/turnstile";

const router = Router();

// Each note is a database row an admin reads: 5 a minute per IP, and a Turnstile token once the keys are set.
router.post("/", rateLimit({ max: 5 }), requireTurnstile(), submitFeedback);

export default router;
