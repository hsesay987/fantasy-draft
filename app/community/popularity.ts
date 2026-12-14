// How a community creation reads in lists: its Community badge and how well liked it is.

/** At least this many thumbs before a share shows, so one vote never reads "100% liked". */
export const MIN_VOTES = 3;

/** "92% liked · 340 plays", or "New · 12 plays" with fewer than 3 votes. */
export function popularity(g: { likes: number; dislikes: number; plays: number }): string {
  const votes = g.likes + g.dislikes;
  const plays = `${g.plays.toLocaleString("en-US")} ${g.plays === 1 ? "play" : "plays"}`;
  return votes < MIN_VOTES ? `New · ${plays}` : `${Math.round((g.likes / votes) * 100)}% liked · ${plays}`;
}

/** The badge on anything a player made: "Community", or nothing once an admin has marked it official. */
export const communityBadge = (g: { source?: string }) => (g.source === "official" ? "" : "Community");
