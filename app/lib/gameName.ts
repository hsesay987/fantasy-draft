import { formatMeta } from "../play/formats";
import { DAILY_TITLES, isDailyGame } from "./daily";
import { CATEGORIES } from "../play/categories";

/** "daily:summit" → "Daily Summit", "pinpoint:films" → "Pinpoint · Films", "swap" → "Daily Letter Swap", "snake" → "Snake Draft". */
const TOPIC_DAILIES: Record<string, string> = { pinpoint: "Pinpoint", thread: "Common Thread", chain: "Six Degrees" };

export function gameName(id: string): string {
  if (id === "swap") return "Daily Letter Swap";
  const [kind, rest] = id.split(":");
  if (kind === "daily" && rest && isDailyGame(rest)) return `Daily ${DAILY_TITLES[rest]}`;
  if (kind && rest && Object.hasOwn(TOPIC_DAILIES, kind)) return `${TOPIC_DAILIES[kind]} · ${CATEGORIES.find((c) => c.id === rest)?.title ?? rest}`;
  return formatMeta(id as never)?.title ?? id;
}
