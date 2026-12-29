// Every game with a daily, in the order the Daily tab shows them. Server dailies (one puzzle for everyone) live at
// /daily/<id>; Letter Swap has one a day on its own page; topic dailies (Pinpoint, Common Thread, Six Degrees) have one puzzle a day per topic on their own pages.
import { DAILY_GAMES, DAILY_TITLES, type DailyGame } from "./daily";
import { LIBRARY } from "../play/library";

export type DailyEntry =
  | { kind: "server"; id: DailyGame; title: string; href: string; libraryId?: string }
  | { kind: "topic"; id: "pinpoint" | "commonthread" | "sixdegrees"; title: string; href: string; libraryId: string; resultPrefix: "pinpoint" | "thread" | "chain" }
  | { kind: "solo"; id: "letterswap"; title: string; href: string; libraryId: string };

export const DAILY_ENTRIES: DailyEntry[] = [
  ...DAILY_GAMES.map((id): DailyEntry => ({ kind: "server", id, title: DAILY_TITLES[id], href: `/daily/${id}`, libraryId: LIBRARY.find((g) => g.daily === id)?.id })),
  { kind: "topic", id: "pinpoint", title: "Pinpoint", href: "/pinpoint", libraryId: "pinpoint", resultPrefix: "pinpoint" },
  { kind: "topic", id: "commonthread", title: "Common Thread", href: "/commonthread", libraryId: "commonthread", resultPrefix: "thread" },
  { kind: "topic", id: "sixdegrees", title: "Six Degrees of…", href: "/sixdegrees", libraryId: "sixdegrees", resultPrefix: "chain" },
  { kind: "solo", id: "letterswap", title: "Letter Swap", href: "/letterswap", libraryId: "letterswap" },
];

/** Library games whose page shows a "Daily #" puzzle: each must have an entry above (checked by a test). */
export const DAILY_LIBRARY_IDS = [...LIBRARY.filter((g) => g.daily).map((g) => g.id), "pinpoint", "commonthread", "sixdegrees", "letterswap"];

/** Today's featured daily for the home page: a different game each day. */
export function featuredDaily(day: string): DailyEntry {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return DAILY_ENTRIES[((n % DAILY_ENTRIES.length) + DAILY_ENTRIES.length) % DAILY_ENTRIES.length]!;
}
