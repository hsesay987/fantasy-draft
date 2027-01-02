// src/middleware/auth.ts
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../lib/prisma";
import { isBanned } from "../lib/bans";
import { jwtSecret } from "../lib/jwtSecret";
import { sessionEnded } from "../lib/sessions";

const BANNED = "This account has been banned.";

const JWT_SECRET = jwtSecret();

export interface AuthedRequest extends Request {
  userId?: string;
}

export function authOptional(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return next();

  const token = auth.slice("Bearer ".length);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string; iat?: number };
    // A banned account, or a sign-in from before a password change, is treated as signed out.
    if (!isBanned(payload.userId) && !sessionEnded(payload.userId, payload.iat)) req.userId = payload.userId;
  } catch {
    // ignore invalid tokens for optional middleware
  }
  next();
}

export function authRequired(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = auth.slice("Bearer ".length);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string; iat?: number };
    if (isBanned(payload.userId)) return res.status(403).json({ error: BANNED });
    if (sessionEnded(payload.userId, payload.iat)) return res.status(401).json({ error: "Please sign in again." });
    req.userId = payload.userId;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

export async function adminRequired(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { isAdmin: true },
    });

    if (!user?.isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    next();
  } catch (err) {
    console.error("adminRequired failed", err);
    return res.status(500).json({ error: "Could not verify permissions" });
  }
}
