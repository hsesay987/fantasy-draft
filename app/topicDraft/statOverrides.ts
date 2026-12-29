// The admin's side of approved stat changes: which stats may be changed. The changes themselves are applied by the
// catalogs (see applyStatOverrides there): the server calls it for rooms, and the browser feeds it through statOverrideFeed.
import { getCatalog } from "./catalogs";
import { statDefs } from "./stats";

export { applyStatOverrides, baseStat } from "./catalogs";
export type { StatOverride } from "./statOverrideFeed";

const itemOf = (topicId: string, itemId: string) => getCatalog(topicId).find((i) => i.id === itemId);

/** Whether an admin may set this stat: an opinion stat the thing has, and a whole number from 0 to 100. */
export function checkOverride(topicId: string, itemId: string, stat: string, value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  const def = statDefs(topicId).find((d) => d.key === stat);
  if (!def || def.method !== "editorial") return { ok: false, error: "Only opinion stats can be changed here." };
  if (typeof itemOf(topicId, itemId)?.stats[stat] !== "number") return { ok: false, error: "That thing isn't in this topic." };
  const n = typeof value === "number" ? value : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 100) return { ok: false, error: "Pick a number from 0 to 100." };
  return { ok: true, value: Math.round(n) };
}
