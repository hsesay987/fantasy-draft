// A published set of draft missions (a community "criteria" game) joins a topic's built-in missions on the setup screen.
import { checkCustom, criteriaMissions, type CustomCriteria } from "../topicDraft/custom";
import type { Scenario } from "../topicDraft/types";

type Deck = { kind: string; title: string; content: unknown } | null | undefined;

/** The deck's missions first (checked again, for its own topic only), then the built-in ones. */
export function missionsWith(pool: string, builtin: Scenario[], deck: Deck): Scenario[] {
  if (!deck || deck.kind !== "criteria") return builtin;
  const checked = checkCustom({ kind: deck.kind, title: deck.title, description: "", content: deck.content });
  if (!checked.ok) return builtin;
  const c = checked.data.content as CustomCriteria;
  return c.topic === pool ? [...criteriaMissions(c), ...builtin] : builtin;
}
