import { autoPick, init as initSnake, pick as snakePick, validatePick, turnPlayer } from "../engine";
import { next, shuffle } from "../rng";
import type { Config, Item, State } from "../types";
import { offerFor, spinLanding, UNLIMITED, type Landing, type SpinKey } from "./wheel";

export type SpinState = {
  draft: State;
  offer: string[];
  rerolls: Record<string, number>;
  options: number;
  seed: number;
  /** What the wheel spins on (era, team, show, position). Missing or empty: a few random items each turn. */
  on?: SpinKey[];
  /** Where the wheel landed this turn; null when nothing in the pool has the spun values. */
  landing?: Landing | null;
  /** The landing the last pick came from, so a vetoed pick is re-made from the same spin. */
  picked?: Landing | null;
};

/** Items the current player could still take. */
function candidates(draft: State, hasRoles: boolean): Item[] {
  const picked = new Set(draft.picks.map((p) => p.itemId));
  return draft.pool
    .filter((i) => !picked.has(i.id) && !draft.banned.includes(i.id))
    .filter((i) => hasRoles || validatePick(draft, i.id).ok);
}

export function makeOffer(draft: State, options: number, seed: number, hasRoles: boolean): [string[], number] {
  const [shuffled, s] = shuffle(candidates(draft, hasRoles).map((i) => i.id), seed);
  return [shuffled.slice(0, options), s];
}

type Deal = { offer: string[]; seed: number; landing?: Landing | null };

/** The next offer: a wheel landing when the draft spins on something, otherwise random options. */
function deal(draft: State, options: number, seed: number, on: SpinKey[] | undefined, spin: { keep?: Landing; not?: Landing } = {}): Deal | null {
  const hasRoles = draft.config.roles.length > 0;
  if (on?.length) {
    const items = candidates(draft, hasRoles);
    const [landing, s1] = spinLanding(items, on, seed, spin);
    if (landing) {
      const [offer, s2] = offerFor(items, landing, on, s1);
      return { offer, seed: s2, landing };
    }
    if (spin.not) return null; // a respin with nowhere else to go
  }
  const [offer, s] = makeOffer(draft, options, seed, hasRoles);
  return on?.length ? { offer, seed: s, landing: null } : { offer, seed: s };
}

export function init(config: Config, pool: Item[], options: number, rerolls: number, seed: number, on?: SpinKey[]): SpinState {
  const draft = initSnake(config, pool);
  const d = deal(draft, options, seed, on)!;
  return { draft, ...d, rerolls: Object.fromEntries(config.players.map((p) => [p, rerolls])), options, ...(on?.length ? { on } : {}) };
}

export function pick(s: SpinState, itemId: string, role?: string): SpinState {
  if (!s.offer.includes(itemId) || !validatePick(s.draft, itemId, role).ok) return s;
  const draft = snakePick(s.draft, itemId, role);
  const was = s.on?.length ? { picked: s.landing ?? null } : {};
  if (draft.done) return { ...s, draft, offer: [], ...(s.on?.length ? { landing: null } : {}), ...was };
  return { ...s, draft, ...deal(draft, s.options, s.seed, s.on)!, ...was };
}

/** After a veto rewinds `draft`: the picker gets a fresh offer from the spin they picked from, when it still has items. */
export function repick(s: SpinState, draft: State): SpinState {
  const hasRoles = draft.config.roles.length > 0;
  if (s.on?.length && s.picked) {
    const [offer, seed] = offerFor(candidates(draft, hasRoles), s.picked, s.on, s.seed);
    if (offer.length) return { ...s, draft, offer, seed, landing: s.picked };
  }
  return { ...s, draft, ...deal(draft, s.options, s.seed, s.on)! };
}

/**
 * Respin costs a token (unless respins are unlimited) and refreshes the offer; the options go back into the pool.
 * On the wheel, `keep` names the parts of the landing to hold ("era" keeps the decade and spins a new team). A respin
 * that has nowhere new to land changes nothing and costs nothing.
 */
export function reroll(s: SpinState, keep: SpinKey[] = []): SpinState {
  if (s.draft.done) return s;
  const p = turnPlayer(s.draft);
  if (s.rerolls[p]! <= 0) return s;
  const held = s.landing ? Object.fromEntries(keep.filter((k) => s.on?.includes(k) && s.landing![k]).map((k) => [k, s.landing![k]!])) : {};
  const d = deal(s.draft, s.options, s.seed, s.on, s.landing ? { keep: held, not: s.landing } : {});
  if (!d) return s;
  const left = s.rerolls[p]! >= UNLIMITED ? UNLIMITED : s.rerolls[p]! - 1;
  return { ...s, ...d, rerolls: { ...s.rerolls, [p]: left } };
}

/** Best of the current offer (AI / timeout). */
export function auto(s: SpinState, weights?: Record<string, number>): SpinState {
  if (s.draft.done) return s;
  const only: State = { ...s.draft, pool: s.draft.pool.filter((i) => s.offer.includes(i.id)) };
  const after = autoPick(only, weights);
  const last = after.picks[after.picks.length - 1];
  if (!last || after.picks.length === s.draft.picks.length) return s;
  return pick(s, last.itemId, last.role);
}

export { next };
