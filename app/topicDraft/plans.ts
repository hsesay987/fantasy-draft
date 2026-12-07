// What each kind of player gets: guests, free accounts and Pro. One place to tune the numbers; the web shows them and
// the API enforces them. `Infinity` means no cap.

export type Tier = "guest" | "free" | "pro";
/** Things that are counted. Games, prompts and retries reset daily (UTC); creations reset monthly. */
export type UsageKind = "game" | "prompt" | "retry" | "creation";

export type Limits = {
  /** Games started per day, solo or as a room host. */
  game: number;
  /** AI write-ups and AI-generated drafts per day. */
  prompt: number;
  /** Free second chances per day without an ad (everyone can still watch an ad for one). */
  retry: number;
  /** Community games, decks or rankings created per month. */
  creation: number;
  /** Play past dailies from the archive (free players get the last few days). */
  archiveDays: number;
  /** Host party rooms with every setting: mixed topics, community decks and custom picks. */
  partyControls: boolean;
  /** List a room publicly, and join public rooms. */
  publicRooms: boolean;
  /** Keep game stats and history on the account. */
  saveStats: boolean;
  /** Change the account icon. */
  avatar: boolean;
  /** Vote on community rankings. */
  vote: boolean;
};

export const LIMITS: Record<Tier, Limits> = {
  guest: { game: 5, prompt: 3, retry: 0, creation: 0, archiveDays: 0, partyControls: false, publicRooms: false, saveStats: false, avatar: false, vote: false },
  free: { game: 15, prompt: 3, retry: 0, creation: 1, archiveDays: 3, partyControls: false, publicRooms: true, saveStats: true, avatar: true, vote: true },
  pro: { game: Infinity, prompt: Infinity, retry: 1, creation: Infinity, archiveDays: Infinity, partyControls: true, publicRooms: true, saveStats: true, avatar: true, vote: true },
};

export const PRO_PRICE = { monthly: "$5/mo", yearly: "$50/yr" } as const;

/** What Pro adds, in the words the upgrade screens use. */
export const PRO_PERKS = [
  "Unlimited games across every mode",
  "Every daily, including the full archive",
  "Unlimited draft and game creation",
  "Unlimited AI prompts and showdown write-ups",
  "Every party-room setting for the games you host",
  "A free second chance every day, no ad",
  "No ads",
] as const;

/** The fields of a user the tier depends on (the API's User row and the web's auth user both have them). */
export type PlanUser = { isAdmin?: boolean | null; isFounder?: boolean | null; subscriptionTier?: string | null; subscriptionEnds?: string | Date | null };

/** Pro is an active subscription, a founder (lifetime) or an admin. */
export function isPro(u: PlanUser | null | undefined, now = Date.now()): boolean {
  if (!u) return false;
  if (u.isAdmin || u.isFounder) return true;
  if (!u.subscriptionTier) return false;
  if (!u.subscriptionEnds) return true;
  return new Date(u.subscriptionEnds).getTime() > now;
}

export const tierOf = (u: PlanUser | null | undefined): Tier => (!u ? "guest" : isPro(u) ? "pro" : "free");

/**
 * Whether Pro is on sale. Until it is ("1" in NEXT_PUBLIC_PRO_LAUNCHED, or PRO_LAUNCHED on the API), nobody can buy it,
 * so nobody is capped for not having it: everyone gets Pro's games, prompts, retries, archive and party settings, and
 * the upgrade buttons are hidden. Sign-in gates (voting, avatars, public rooms, saved stats, creating) stay as they are.
 */
export const PRO_LAUNCHED = (process.env.NEXT_PUBLIC_PRO_LAUNCHED ?? process.env.PRO_LAUNCHED) === "1";

/** What a tier actually gets right now: its own limits once Pro is on sale, and Pro's paid perks before that. */
export function limitsFor(tier: Tier, launched = PRO_LAUNCHED): Limits {
  const own = LIMITS[tier];
  if (launched || tier === "pro") return own;
  const pro = LIMITS.pro;
  return { ...own, game: pro.game, prompt: pro.prompt, retry: pro.retry, archiveDays: pro.archiveDays, partyControls: pro.partyControls, creation: tier === "guest" ? own.creation : pro.creation };
}
export const limitOf = (tier: Tier, kind: UsageKind, launched = PRO_LAUNCHED): number => limitsFor(tier, launched)[kind];

/** Paid features (old premium topics, Pro room settings) are open to everyone until Pro goes on sale. */
export const unlocked = (u: PlanUser | null | undefined, launched = PRO_LAUNCHED): boolean => !launched || isPro(u);

/** The counting period a use falls in: the UTC day, or the UTC month for creations. */
export function periodOf(kind: UsageKind, now = new Date()): string {
  const iso = now.toISOString();
  return kind === "creation" ? iso.slice(0, 7) : iso.slice(0, 10);
}

/**
 * Why a party-room setup needs a Pro host, or null when any host may run it. Free hosts get one topic or deck with the
 * standard options; Pro unlocks mixing topics, community decks and custom picks.
 */
export function proOnlySetup(setup: { pools?: unknown; custom?: unknown; opts?: { customItems?: unknown } } | null | undefined): string | null {
  if (!setup) return null;
  if (Array.isArray(setup.pools) && setup.pools.length > 1) return "Mixing topics in one game is a Pro setting";
  if (setup.custom) return "Community decks in rooms are a Pro setting";
  if (Array.isArray(setup.opts?.customItems) && setup.opts.customItems.length) return "Custom picks are a Pro setting";
  return null;
}
