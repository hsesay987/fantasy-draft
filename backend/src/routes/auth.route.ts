// src/routes/auth.route.ts
import { Router } from "express";
import * as authController from "../controllers/auth.controller";
import { authOptional, authRequired } from "../middleware/auth";
import { rateLimit } from "../lib/rateLimit";
import { requireTurnstile } from "../lib/turnstile";

const router = Router();

// Password guessing and sign-up floods: 10 a minute per IP. Mail senders are tighter so nobody can spam an inbox.
const strict = rateLimit({ max: 10 });
const mail = rateLimit({ max: 3 });
// Bots: sign-up and reset mail also need a Cloudflare Turnstile token (off until TURNSTILE_SECRET_KEY is set).
const human = requireTurnstile();

router.post("/signup", strict, human, authController.signup);
router.post("/login", strict, authController.login);
router.get("/me", authController.me);
router.put("/me", authRequired, authController.updateProfile);
router.get("/username", rateLimit({ max: 60 }), authOptional, authController.usernameAvailable);
router.put("/username", strict, authRequired, authController.updateUsername);
router.get("/verify", authController.verifyEmail);
router.post("/forgot-password", mail, human, authController.forgotPassword);
router.post("/reset-password", strict, authController.resetPassword);
router.post("/google", strict, authController.googleAuth);
router.post(
  "/resend-verification",
  mail,
  authController.resendVerification
);
router.post(
  "/change-password",
  strict,
  authRequired,
  authController.changePassword
);

export default router;
