import { createHash } from "crypto";

/**
 * Marks which browser made a guest's draft: a hash of its private guest id (the X-Guest-Id header). The hash is kept in
 * the draft's rules, which anyone can read; the id itself can't be worked out from it.
 */
export function guestKey(guestId: unknown): string | null {
  if (typeof guestId !== "string" || guestId.length < 16 || guestId.length > 100) return null;
  return createHash("sha256").update(`draft:${guestId}`).digest("hex");
}
