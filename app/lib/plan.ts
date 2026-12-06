// The player's plan on the web: who they are to the API (account token or guest id), what they have left today, and
// the sheet that opens when a cap is reached. The numbers themselves live in topicDraft/plans.ts.
import type { Tier, UsageKind } from "../topicDraft/plans";

// Kept here rather than imported, so the room client (which imports this file) has no import cycle.
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const GUEST_KEY = "toppic:voter:v1"; // the same anonymous id the trivia ratings use
let memoryGuest: string | null = null;
function guestId(): string {
  try {
    let v = localStorage.getItem(GUEST_KEY);
    if (!v) { v = crypto.randomUUID(); localStorage.setItem(GUEST_KEY, v); }
    return v;
  } catch {
    return (memoryGuest ??= `anon-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`);
  }
}

/** The account token if signed in, and this browser's guest id either way (the API counts guests by it). */
export function identityHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  try {
    const t = localStorage.getItem("authToken");
    if (t) h.Authorization = `Bearer ${t}`;
  } catch { /* storage unavailable */ }
  h["X-Guest-Id"] = guestId();
  return h;
}

export type Usage = { tier: Tier; usage: Record<UsageKind, { used: number; limit: number | null }> };

export async function fetchUsage(): Promise<Usage | null> {
  try {
    const r = await fetch(`${API_URL}/usage`, { headers: identityHeaders() });
    return r.ok ? ((await r.json()) as Usage) : null;
  } catch {
    return null;
  }
}

export type Limited = { reason: string; tier?: Tier; kind?: UsageKind };
const EVENT = "toppic:limit";

/** Open the "limit reached" sheet (LimitSheet listens). */
export const showLimit = (l: Limited) => { try { window.dispatchEvent(new CustomEvent<Limited>(EVENT, { detail: l })); } catch { /* not in a browser */ } };
export const onLimit = (f: (l: Limited) => void) => {
  const h = (e: Event) => f((e as CustomEvent<Limited>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
};

/**
 * Take one use before something capped starts. False (and the sheet opens) when the cap is reached. A network failure
 * counts as yes: an unreachable API should never stop someone playing.
 */
export async function takeUse(kind: UsageKind): Promise<boolean> {
  try {
    const r = await fetch(`${API_URL}/usage/${kind}`, { method: "POST", headers: { "Content-Type": "application/json", ...identityHeaders() } });
    if (r.status !== 402) return true;
    const d = (await r.json()) as { error?: string; tier?: Tier };
    showLimit({ reason: d.error ?? "Limit reached", tier: d.tier, kind });
    return false;
  } catch {
    return true;
  }
}

/** A 402 from any API call (a Pro setting, a cap) opens the same sheet. Returns true when it did. */
export function limitFrom(status: number, data: { error?: string } | null | undefined): boolean {
  if (status !== 402) return false;
  showLimit({ reason: data?.error ?? "That needs Pro" });
  return true;
}
