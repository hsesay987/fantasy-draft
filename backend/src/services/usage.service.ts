// Caps on games, AI prompts, retries and creations for guests and free accounts (Pro has none). The numbers live in
// shared/topicDraft/plans.ts; this file counts uses and says yes or no.
import { limitOf, periodOf, PRO_LAUNCHED, tierOf, type PlanUser, type Tier, type UsageKind } from "../shared/topicDraft/plans";

export const USAGE_KINDS: UsageKind[] = ["game", "prompt", "retry", "creation"];
export const isUsageKind = (k: unknown): k is UsageKind => typeof k === "string" && (USAGE_KINDS as string[]).includes(k);

export type UsageStore = {
  /** Add one use if the count is below `limit`; returns the count after, or null when the cap was already reached. */
  bump(subject: string, kind: UsageKind, period: string, limit: number): Promise<number | null>;
  /** The counts for a subject in the given periods. */
  counts(subject: string, keys: { kind: UsageKind; period: string }[]): Promise<Partial<Record<UsageKind, number>>>;
};

/** "u:<id>" for an account; "g:<id>" for a browser's guest id; "ip:<ip>" when a guest sent none. */
export function subjectOf(userId: string | undefined, guestId: unknown, ip: string | undefined): string {
  if (userId) return `u:${userId}`;
  if (typeof guestId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(guestId)) return `g:${guestId}`;
  return `ip:${ip ?? "anon"}`;
}

export type Verdict = { ok: boolean; tier: Tier; kind: UsageKind; used: number; limit: number | null };

/** Before Pro is on sale guests and free players are uncapped, but their uses are still counted up to this, to see real numbers. */
const UNCAPPED = 1_000_000_000;

export async function consume(store: UsageStore, subject: string, tier: Tier, kind: UsageKind, now = new Date(), launched = PRO_LAUNCHED): Promise<Verdict> {
  const limit = limitOf(tier, kind, launched);
  if (limit === Infinity) {
    if (launched || tier === "pro") return { ok: true, tier, kind, used: 0, limit: null };
    const after = await store.bump(subject, kind, periodOf(kind, now), UNCAPPED);
    return { ok: true, tier, kind, used: after ?? 0, limit: null };
  }
  if (limit <= 0) return { ok: false, tier, kind, used: 0, limit };
  const after = await store.bump(subject, kind, periodOf(kind, now), limit);
  return after == null ? { ok: false, tier, kind, used: limit, limit } : { ok: true, tier, kind, used: after, limit };
}

export async function usageOf(store: UsageStore, subject: string, tier: Tier, now = new Date(), launched = PRO_LAUNCHED) {
  const counts = await store.counts(subject, USAGE_KINDS.map((kind) => ({ kind, period: periodOf(kind, now) })));
  return Object.fromEntries(USAGE_KINDS.map((k) => { const l = limitOf(tier, k, launched); return [k, { used: counts[k] ?? 0, limit: l === Infinity ? null : l }]; })) as Record<UsageKind, { used: number; limit: number | null }>;
}

/** The message a capped player sees, pointing guests at an account and free players at Pro. */
export function capMessage(v: Verdict): string {
  const what = { game: "games for today", prompt: "AI prompts for today", retry: "free retries for today", creation: "creations for this month" }[v.kind];
  if (v.tier === "guest") return v.kind === "creation" ? "Sign in to create your own games" : `You've used your ${what}. Sign in for more, or go Pro for unlimited`;
  return `You've used your ${what}. Go Pro for unlimited`;
}

/** Test store. */
export function memoryUsageStore(): UsageStore {
  const m = new Map<string, number>();
  const key = (s: string, k: string, p: string) => `${s}|${k}|${p}`;
  return {
    async bump(subject, kind, period, limit) {
      const k = key(subject, kind, period), n = m.get(k) ?? 0;
      if (n >= limit) return null;
      m.set(k, n + 1);
      return n + 1;
    },
    async counts(subject, keys) {
      return Object.fromEntries(keys.map(({ kind, period }) => [kind, m.get(key(subject, kind, period)) ?? 0]));
    },
  };
}

export type { PlanUser };
export { tierOf };
