// Postgres counts for usage caps. The increment and the cap check are one statement, so two tabs cannot both take the
// last free game.
import crypto from "crypto";
import { tierOf, type Tier } from "../shared/topicDraft/plans";
import type { UsageStore } from "./usage.service";

/** The client is loaded on first use, so code that only imports this file (tests, CI without a database) never connects. */
const db = () => require("../lib/prisma").default as typeof import("../lib/prisma").default; // eslint-disable-line @typescript-eslint/no-require-imports

export const prismaUsageStore: UsageStore = {
  async bump(subject, kind, period, limit) {
    const rows = await db().$queryRaw<{ count: number }[]>`
      INSERT INTO "UsageCounter" ("id", "subject", "kind", "period", "count", "updatedAt")
      VALUES (${crypto.randomUUID()}, ${subject}, ${kind}, ${period}, 1, NOW())
      ON CONFLICT ("subject", "kind", "period") DO UPDATE SET "count" = "UsageCounter"."count" + 1, "updatedAt" = NOW()
      WHERE "UsageCounter"."count" < ${limit}
      RETURNING "count"`;
    return rows[0] ? Number(rows[0].count) : null;
  },
  async counts(subject, keys) {
    const rows = await db().usageCounter.findMany({ where: { subject, OR: keys.map((k) => ({ kind: k.kind, period: k.period })) } });
    return Object.fromEntries(rows.map((r) => [r.kind, r.count]));
  },
};

// A user's tier changes rarely (a subscription starts or ends), so it is cached for a minute per user.
const cache = new Map<string, { tier: Tier; at: number }>();
export async function tierForUser(userId: string | undefined): Promise<Tier> {
  if (!userId) return "guest";
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < 60_000) return hit.tier;
  const u = await db().user.findUnique({ where: { id: userId }, select: { isAdmin: true, isFounder: true, subscriptionTier: true, subscriptionEnds: true } });
  const tier = u ? tierOf(u) : "guest";
  cache.set(userId, { tier, at: Date.now() });
  return tier;
}
export const forgetTier = (userId: string) => cache.delete(userId);
