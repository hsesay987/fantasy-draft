// Admin review of community work (custom games and player rankings): the mature label and an admin's decisions.
// Both kinds of work share these rules; each service applies them to its own rows.

export type Reviewable = { status: string; mature: boolean; matureSource: string | null; reviewedAt: Date | null; reports: number };

/** What the admin review page can list. Each test is also the in-memory stores' filter. */
export const REVIEW_WHERE = {
  unreviewed: (r: Reviewable) => r.status === "published" && !r.reviewedAt,
  mature: (r: Reviewable) => r.mature && r.status !== "removed",
  reported: (r: Reviewable) => r.reports > 0 && r.status !== "removed",
  hidden: (r: Reviewable) => r.status === "hidden",
  all: (r: Reviewable) => r.status === "published" || r.status === "hidden",
} as const;
export type ReviewFilter = keyof typeof REVIEW_WHERE;
export const reviewFilter = (v: unknown): ReviewFilter => (Object.keys(REVIEW_WHERE).includes(String(v)) ? String(v) : "unreviewed") as ReviewFilter;

/** The same tests as REVIEW_WHERE, as Prisma filters. */
export const REVIEW_PRISMA: Record<ReviewFilter, object> = {
  unreviewed: { status: "published", reviewedAt: null },
  mature: { mature: true, status: { not: "removed" } },
  reported: { reports: { gt: 0 }, status: { not: "removed" } },
  hidden: { status: "hidden" },
  all: { status: { in: ["published", "hidden"] } },
};

export const REVIEW_ACTIONS = ["approve", "mature", "notmature", "hide", "remove"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];
export const isReviewAction = (v: unknown): v is ReviewAction => REVIEW_ACTIONS.includes(v as ReviewAction);

export const HIDDEN = "An admin took this down. Contact us if you think that was a mistake.";

/** The change an admin's decision makes. Every decision counts as a review; approving hidden work puts it back up, reports cleared. */
export function reviewPatch(action: ReviewAction, status: string): Partial<Reviewable> {
  const reviewedAt = new Date();
  switch (action) {
    case "approve": return { reviewedAt, reports: 0, ...(status === "hidden" ? { status: "published" } : {}) };
    case "mature": return { reviewedAt, mature: true, matureSource: "admin" };
    case "notmature": return { reviewedAt, mature: false, matureSource: "admin" };
    case "hide": return { reviewedAt, status: "hidden" };
    case "remove": return { reviewedAt, status: "removed" };
  }
}

/**
 * Who says work is mature: the author's tick, the text filter, or an admin who said so. An admin's
 * "not mature" lasts until the next change; the filter is asked again then. `filter` undefined means it wasn't asked.
 */
export function matureFrom(existing: Pick<Reviewable, "mature" | "matureSource"> | null, authorTick: unknown, filter: boolean | undefined): Pick<Reviewable, "mature" | "matureSource"> {
  const tick = typeof authorTick === "boolean" ? authorTick : !!existing && existing.matureSource === "author" && existing.mature;
  if (tick) return { mature: true, matureSource: "author" };
  if (filter) return { mature: true, matureSource: "filter" };
  if (existing?.matureSource === "admin" && existing.mature) return { mature: true, matureSource: "admin" };
  // A filter label sticks until the filter is asked again and says otherwise.
  if (filter === undefined && existing?.matureSource === "filter" && existing.mature) return { mature: true, matureSource: "filter" };
  return { mature: false, matureSource: null };
}
