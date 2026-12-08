import { formatMeta } from "../play/formats";
import { DAILY_TITLES, isDailyGame } from "./daily";
import { CATEGORIES } from "../play/categories";

/** "daily:summit" → "Daily Summit", "pinpoint:films" → "Pinpoint · Films", "snake" → "Snake Draft". */
export function gameName(id: string): string {
  const [kind, rest] = id.split(":");
  if (kind === "daily" && rest && isDailyGame(rest)) return `Daily ${DAILY_TITLES[rest]}`;
  if ((kind === "pinpoint" || kind === "thread") && rest) return `${kind === "pinpoint" ? "Pinpoint" : "Common Thread"} · ${CATEGORIES.find((c) => c.id === rest)?.title ?? rest}`;
  return formatMeta(id as never)?.title ?? id;
}
