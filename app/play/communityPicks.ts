// "Community picks": community decks an admin added to the game. They join the game's own deck and mission lists.
import { checkCustom, criteriaMissions, type CustomCriteria, type CustomKind } from "../topicDraft/custom";
import type { Scenario } from "../topicDraft/types";
import type { FormatId } from "./types";
import { MIX_ALL, togglePool } from "./poolToggle";
import type { TopicOption } from "./topicOptions";

/** A pick as /custom/featured sends it. Only draft missions carry their content; the server loads party decks itself. */
export type Pick = { slug: string; kind: string; title: string; author: string; content?: unknown };

/** The community kind each room game deals from. */
const DECK_KIND: Partial<Record<FormatId, CustomKind>> = { vote: "vote", insync: "insync", sayless: "sayless", dodge: "dodge", partytrivia: "summit", toprung: "summit", npat: "npat" };
export const deckKindFor = (format: FormatId): CustomKind | null => DECK_KIND[format] ?? null;

export const PICK_PREFIX = "custom:";
export const isPick = (id: string) => id.startsWith(PICK_PREFIX);

/** The picks a room game can play, as options for its deck list. */
export function pickOptions(picks: Pick[], format: FormatId): TopicOption[] {
  const kind = DECK_KIND[format];
  return kind ? picks.filter((p) => p.kind === kind).map((p) => ({ id: `${PICK_PREFIX}${p.slug}`, title: p.title, blurb: `Community pick · by ${p.author}` })) : [];
}

/** Tap a deck. A community pick plays alone, so picking one clears the others and picking a built-in deck clears it. */
export function choosePool(value: string[], id: string, builtIn: string[]): string[] {
  if (isPick(id)) return [id];
  const kept = value.filter((v) => !isPick(v));
  if (id === MIX_ALL) return togglePool(kept, id, builtIn);
  return kept.length ? togglePool(kept, id, builtIn) : builtIn.includes(id) ? [id] : value;
}

/** A topic's draft-mission picks as missions, checked again. Ids are `cp-<slug>-<n>` so two picks never collide. */
export function pickMissions(picks: Pick[], pool: string): Scenario[] {
  return picks.filter((p) => p.kind === "criteria").flatMap((p) => {
    const checked = checkCustom({ kind: "criteria", title: p.title, description: "", content: p.content });
    if (!checked.ok) return [];
    const c = checked.data.content as CustomCriteria;
    return c.topic === pool ? criteriaMissions(c).map((m, n) => ({ ...m, id: `cp-${p.slug}-${n}` })) : [];
  });
}

/** The pick a mission id came from, so a game on it counts as a play. */
export const pickSlugOf = (missionId: string) => /^cp-([a-z0-9]{8})-\d+$/.exec(missionId)?.[1] ?? null;

/** A share code from what a host typed or pasted: the code itself, or a /community/<code> link. */
export function slugFromInput(text: string): string | null {
  const t = text.trim().toLowerCase();
  const m = /^([a-z0-9]{8})$/.exec(t) ?? /\/community\/([a-z0-9]{8})(?:[/?#]|$)/.exec(t);
  return m?.[1] ?? null;
}

/** A community deck a host found in the lobby, as a deck-list option. */
export const deckOption = (d: { slug: string; title: string; author: string }): TopicOption => ({ id: `${PICK_PREFIX}${d.slug}`, title: d.title, blurb: `Community deck · by ${d.author}` });

/** Pre-approved community decks a tournament lineup can plan for this game, as deck options. */
export function lineupOptions(decks: Pick[], format: FormatId): TopicOption[] {
  const kind = DECK_KIND[format];
  return kind ? decks.filter((d) => d.kind === kind).map((d) => ({ id: `${PICK_PREFIX}${d.slug}`, title: d.title, blurb: `Pre-approved community deck · by ${d.author}` })) : [];
}
