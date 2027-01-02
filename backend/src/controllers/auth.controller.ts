// src/controllers/auth.controller.ts
import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import prisma from "../lib/prisma";
import { jwtSecret } from "../lib/jwtSecret";
import { endSessionsBefore, sessionCut, TOKEN_DAYS } from "../lib/sessions";
import { sendVerificationEmail, sendPasswordResetEmail } from "../lib/email";
import { OAuth2Client } from "google-auth-library";
import { available, setUsername } from "../services/username.service";
import { prismaUsernameStore } from "../services/username.store";
import { moderate } from "../lib/moderation";
import { checkUsername } from "../shared/topicDraft/username";
import { Prisma, type User } from "@prisma/client";
import { cleanAvatar } from "../shared/topicDraft/avatar";

const JWT_SECRET = jwtSecret();
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

/** What the signed-in player's own profile returns. */
const PROFILE = {
  id: true, email: true, name: true, emailVerified: true, isAdmin: true, isOwner: true, username: true,
  isFounder: true, subscriptionTier: true, subscriptionEnds: true, avatar: true,
} as const;

/** The account sent back with a new sign-in token. */
const accountOf = ({ id, email, name, emailVerified, isAdmin, isOwner, username, isFounder, subscriptionTier, subscriptionEnds }: User) =>
  ({ id, email, name, emailVerified, isAdmin, isOwner, username, isFounder, subscriptionTier, subscriptionEnds });

/** Same rule as changing a password; also turns away values that are not text. */
const goodPassword = (p: unknown): p is string => typeof p === "string" && p.length >= 6;
const SHORT_PASSWORD = "Password must be at least 6 characters.";

function signToken(userId: string) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: `${TOKEN_DAYS}d` });
}

async function createVerificationToken(userId: string) {
  await prisma.verificationToken.deleteMany({ where: { userId } });

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24); // 24h

  await prisma.verificationToken.create({
    data: {
      userId,
      token,
      expiresAt,
    },
  });

  return token;
}

export async function signup(req: Request, res: Response) {
  const { email, password, name } = req.body;
  if (typeof email !== "string" || !email) return res.status(400).json({ error: "Email is required" });
  if (!goodPassword(password)) return res.status(400).json({ error: SHORT_PASSWORD });

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(400).json({ error: "Email already in use" });

  // A username picked on the form is checked first, so a taken or rude one doesn't leave a half-made account.
  let username: { value: string; key: string } | null = null;
  if (req.body?.username) {
    const free = await available(prismaUsernameStore, moderate, req.body.username);
    if (!free.free) return res.status(400).json({ error: free.reason });
    const c = checkUsername(req.body.username);
    if (c.ok) username = c;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const userCount = await prisma.user.count();

  const isFounder = userCount < 250;

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name,
      isFounder,
      subscriptionTier: isFounder ? "founder" : null,
      ...(username ? { username: username.value, usernameKey: username.key, usernameChangedAt: new Date() } : {}),
    },
  });

  // create verification token
  const token = await createVerificationToken(user.id);

  const verifyUrl = `${FRONTEND_URL}/verify-email?token=${token}`;

  try {
    await sendVerificationEmail({
      to: email,
      name,
      verifyUrl,
    });
  } catch (err) {
    console.error("Failed to send verification email", err);
    try {
      await prisma.verificationToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    } catch (cleanupErr) {
      console.error("Failed to clean up user after email failure", cleanupErr);
    }
    return res
      .status(500)
      .json({ error: "Could not send verification email. Please try again." });
  }

  return res.status(201).json({
    message: "Signup successful. Check your email to verify.",
  });
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ error: "Invalid credentials" });

  if (!user.passwordHash) {
    return res.status(400).json({
      error: "Account uses Google sign-in. Please continue with Google.",
    });
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return res.status(400).json({ error: "Invalid credentials" });
  if (user.bannedAt) return res.status(403).json({ error: "This account has been banned." });

  if (!user.emailVerified) {
    return res.status(403).json({
      error: "Email not verified. Please verify before logging in.",
    });
  }

  const token = signToken(user.id);

  return res.json({
    token,
    user: accountOf(user),
  });
}

export async function verifyEmail(req: Request, res: Response) {
  const token = req.query.token as string | undefined;
  if (!token) return res.status(400).json({ error: "Missing token" });

  const record = await prisma.verificationToken.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!record) return res.status(400).json({ error: "Invalid token" });
  if (record.expiresAt < new Date())
    return res.status(400).json({ error: "Token expired" });

  await prisma.user.update({
    where: { id: record.userId },
    data: { emailVerified: true },
  });

  await prisma.verificationToken.delete({ where: { id: record.id } });

  // You can redirect to frontend
  return res.json({ message: "Email verified. You can now log in." });
}

export async function me(req: Request & { userId?: string }, res: Response) {
  if (!req.userId) return res.status(200).json({ user: null });

  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: PROFILE,
  });

  return res.json({ user });
}

export async function forgotPassword(req: Request, res: Response) {
  const { email } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user)
    return res.json({ message: "If the email exists, a reset link was sent." });

  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60);

  await prisma.passwordResetToken.create({
    data: { userId: user.id, token, expiresAt },
  });

  const resetUrl = `${FRONTEND_URL}/reset-password?token=${token}`;

  try {
    await sendPasswordResetEmail({ to: email, name: user.name, resetUrl });
  } catch (err) {
    console.error("Failed to send password reset email", err);
    return res
      .status(500)
      .json({ error: "Unable to send password reset email." });
  }

  res.json({ message: "Check your email for reset instructions." });
}

export async function resetPassword(req: Request, res: Response) {
  const { token, password } = req.body;
  if (typeof token !== "string" || !token) return res.status(400).json({ error: "Invalid or expired token" });
  if (!goodPassword(password)) return res.status(400).json({ error: SHORT_PASSWORD });

  const record = await prisma.passwordResetToken.findUnique({
    where: { token },
  });
  if (!record || record.expiresAt < new Date())
    return res.status(400).json({ error: "Invalid or expired token" });

  const user = await prisma.user.findUnique({
    where: { id: record.userId },
  });

  if (!user) return res.status(400).json({ error: "User no longer exists." });

  const hash = await bcrypt.hash(password, 10);

  const cut = sessionCut();
  await prisma.user.update({
    where: { id: record.userId },
    data: { passwordHash: hash, sessionsFrom: cut },
  });
  endSessionsBefore(record.userId, cut);

  await prisma.passwordResetToken.deleteMany({
    where: { userId: record.userId },
  });

  res.json({ message: "Password reset successful" });
}

const client = new OAuth2Client(GOOGLE_CLIENT_ID);

export async function googleAuth(req: Request, res: Response) {
  const { credential } = req.body;

  if (!GOOGLE_CLIENT_ID) {
    return res
      .status(500)
      .json({ error: "Google login not configured on the server." });
  }

  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();
  if (!payload?.email)
    return res.status(400).json({ error: "Invalid Google token" });
  if (!payload.email_verified)
    return res.status(400).json({ error: "Verify your email with Google first." });

  let user = await prisma.user.findUnique({ where: { email: payload.email } });

  if (!user) {
    const userCount = await prisma.user.count();
    const isFounder = userCount < 250;

    user = await prisma.user.create({
      data: {
        email: payload.email,
        name: payload.name,
        googleId: payload.sub,
        emailVerified: true,
        isFounder,
        subscriptionTier: isFounder ? "founder" : null,
      },
    });
  } else if (user.bannedAt) {
    return res.status(403).json({ error: "This account has been banned." });
  } else if (!user.emailVerified) {
    // Whoever made this account never proved they own the email, and Google just did prove it. Drop the old password
    // and links, or a stranger who signed up with this email first could still get in.
    user = await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, passwordHash: null },
    });
    await prisma.verificationToken.deleteMany({ where: { userId: user.id } });
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
  }

  const token = signToken(user.id);

  res.json({
    token,
    user: accountOf(user),
  });
}

export async function resendVerification(req: Request, res: Response) {
  const { email } = req.body;

  if (!email) return res.status(400).json({ error: "Email is required" });

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.json({
      message: "If the email exists, a verification link was sent.",
    });
  }

  if (user.emailVerified) {
    return res.status(400).json({ error: "Email already verified." });
  }

  const token = await createVerificationToken(user.id);
  const verifyUrl = `${FRONTEND_URL}/verify-email?token=${token}`;

  try {
    await sendVerificationEmail({
      to: user.email,
      name: user.name,
      verifyUrl,
    });
  } catch (err) {
    console.error("Failed to resend verification email", err);
    return res
      .status(500)
      .json({ error: "Unable to send verification email right now." });
  }

  return res.json({
    message: "Verification email sent if the address is valid.",
  });
}

export async function updateProfile(
  req: Request & { userId?: string },
  res: Response
) {
  const { name } = req.body;

  if (!req.userId) return res.status(401).json({ error: "Unauthorized" });

  // The icon is optional in an update: leave it out to keep it, send null to clear it.
  const avatar = "avatar" in (req.body ?? {}) ? cleanAvatar(req.body.avatar) : undefined;
  if ("avatar" in (req.body ?? {}) && avatar === undefined) return res.status(400).json({ error: "Invalid icon" });

  const updated = await prisma.user.update({
    where: { id: req.userId },
    data: { ...(name !== undefined ? { name } : {}), ...(avatar !== undefined ? { avatar: avatar ?? Prisma.JsonNull } : {}) },
    select: PROFILE,
  });

  res.json({ user: updated });
}

export async function changePassword(
  req: Request & { userId?: string },
  res: Response
) {
  const { currentPassword, newPassword } = req.body;

  if (!req.userId) return res.status(401).json({ error: "Unauthorized" });
  if (!goodPassword(newPassword)) {
    return res
      .status(400)
      .json({ error: "New password must be at least 6 characters." });
  }

  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user) return res.status(404).json({ error: "User not found" });

  if (user.passwordHash) {
    if (!currentPassword) {
      return res
        .status(400)
        .json({ error: "Current password is required to change it." });
    }
    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) return res.status(400).json({ error: "Incorrect password." });
  }

  const newHash = await bcrypt.hash(newPassword, 10);

  const cut = sessionCut();
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newHash, sessionsFrom: cut },
  });
  endSessionsBefore(user.id, cut);

  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });

  // Other devices are signed out; this one gets a new token.
  res.json({ message: "Password updated.", token: signToken(user.id) });
}

/** GET /auth/username?u= : whether a username is free (the signed-in player's own name counts as free). */
export async function usernameAvailable(req: Request & { userId?: string }, res: Response) {
  res.json(await available(prismaUsernameStore, moderate, req.query.u, req.userId));
}

/** PUT /auth/username : pick or change your username. */
export async function updateUsername(req: Request & { userId?: string }, res: Response) {
  const r = await setUsername(prismaUsernameStore, moderate, req.userId!, req.body?.username);
  if (r.ok === false) return res.status(r.status).json({ error: r.error });
  res.json(r);
}
