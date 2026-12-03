import type { NextFunction, Request, Response } from "express";
import { captureError } from "./monitoring";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Checks a Cloudflare Turnstile token. Without TURNSTILE_SECRET_KEY the check is off and every request passes, so
 * the site keeps working until the keys are set. If Cloudflare cannot be reached the request also passes (and the
 * error is logged): an outage there should not stop sign-ups, and the rate limits still apply.
 */
export async function verifyTurnstile(
  token: unknown,
  ip: string | undefined,
  secret: string | undefined = process.env.TURNSTILE_SECRET_KEY,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!secret) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) });
    const res = await fetchImpl(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5_000) });
    if (!res.ok) throw new Error(`turnstile ${res.status}`);
    const j: any = await res.json();
    return j?.success === true;
  } catch (e) {
    captureError(e, { where: "turnstile_verify" });
    return true;
  }
}

/** Route guard: the browser sends the widget's token as `turnstileToken` in the JSON body. */
export function requireTurnstile() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (await verifyTurnstile(req.body?.turnstileToken, req.ip)) return next();
    res.status(400).json({ error: "Please complete the human check and try again." });
  };
}
