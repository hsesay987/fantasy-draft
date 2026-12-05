import { next, shuffle } from "../rng";

export type AuctionState = {
  players: string[];
  budget: number;
  teamSize: number;
  rosters: Record<string, { itemId: string; price: number }[]>;
  budgets: Record<string, number>;
  queue: string[];
  leftover: string[];
  index: number;
  bid: { amount: number; by: string | null };
  /** Players who said "I'm out" on the current lot (final for that lot). */
  passed: Record<string, boolean>;
  /** How many players already passed the opening turn on this lot. */
  openTurn: number;
  deadline: number | null;
  baseMs: number;
  bumpMs: number;
  openMs: number;
  lastSold: { itemId: string; by: string | null; price: number } | null;
  done: boolean;
  seed: number;
  /** Random-roll mode: each lot, the next nominator picks which of N rolled characters goes up for bid. */
  nominate?: { n: number; offer: string[] | null };
};

export function init(o: {
  players: string[];
  budget: number;
  teamSize: number;
  poolIds: string[];
  seed: number;
  baseMs?: number;
  bumpMs?: number;
  openMs?: number;
  nominate?: { n: number };
}): AuctionState {
  const need = o.players.length * o.teamSize;
  const [shuffled, seed] = shuffle(o.poolIds, o.seed);
  const take = Math.min(shuffled.length, Math.ceil(need * 2.2));
  return {
    players: o.players,
    budget: o.budget,
    teamSize: o.teamSize,
    rosters: Object.fromEntries(o.players.map((p) => [p, []])),
    budgets: Object.fromEntries(o.players.map((p) => [p, o.budget])),
    queue: shuffled.slice(0, take),
    leftover: shuffled.slice(take),
    index: 0,
    bid: { amount: 0, by: null },
    passed: {},
    openTurn: 0,
    deadline: null,
    baseMs: o.baseMs ?? 15000,
    bumpMs: o.bumpMs ?? 6000,
    openMs: o.openMs ?? 9000,
    lastSold: null,
    done: false,
    seed,
    nominate: o.nominate ? { n: o.nominate.n, offer: null } : undefined,
  };
}

/** The lot being bid on (null while a nominator is still choosing it). */
export const currentItem = (s: AuctionState) => (s.done || s.nominate?.offer ? null : (s.queue[s.index] ?? null));

const rollOffer = (s: AuctionState): string[] => s.queue.slice(s.index, s.index + (s.nominate?.n ?? 0));
export const slotsLeft = (s: AuctionState, p: string) => s.teamSize - s.rosters[p]!.length;

/** Most this player can bid: must keep $1 for every other empty slot. */
export function maxBid(s: AuctionState, p: string): number {
  const left = slotsLeft(s, p);
  if (left <= 0) return 0;
  return s.budgets[p]! - (left - 1);
}

/** Players who can still win this lot (roster not full). */
export const activePlayers = (s: AuctionState) => s.players.filter((p) => slotsLeft(s, p) > 0);

/** Whose turn it is to make the opening bid; rotates each lot and skips full rosters. */
export function opener(s: AuctionState): string | null {
  const n = s.players.length;
  let seen = 0;
  for (let i = 0; i < n; i++) {
    const p = s.players[(s.index + i) % n]!;
    if (slotsLeft(s, p) > 0) {
      if (seen === s.openTurn) return p;
      seen++;
    }
  }
  return null;
}

export function open(s: AuctionState, now: number): AuctionState {
  if (s.deadline != null || s.done) return s;
  return { ...s, deadline: now + s.openMs, nominate: s.nominate ? { ...s.nominate, offer: rollOffer(s) } : undefined };
}

/** Who chooses the lot in nominate mode (same rotation as the opening bid). */
export const nominator = (s: AuctionState) => (s.nominate?.offer ? opener({ ...s, openTurn: 0 }) : null);

export function nominate(s: AuctionState, p: string, itemId: string, now: number): AuctionState {
  const offer = s.nominate?.offer;
  if (s.done || !offer || nominator(s) !== p || !offer.includes(itemId)) return s;
  const queue = [...s.queue];
  const at = queue.indexOf(itemId, s.index);
  [queue[s.index], queue[at]] = [queue[at]!, queue[s.index]!];
  return { ...s, queue, nominate: { ...s.nominate!, offer: null }, deadline: now + s.openMs };
}

export function validateBid(s: AuctionState, p: string, amount: number): { ok: true } | { ok: false; reason: string } {
  if (s.done || s.deadline == null) return { ok: false, reason: "No lot open" };
  if (s.nominate?.offer) return { ok: false, reason: `Waiting for ${nominator(s)} to nominate a lot` };
  if (!Number.isInteger(amount)) return { ok: false, reason: "Whole dollars only" };
  if (slotsLeft(s, p) <= 0) return { ok: false, reason: "Your team is full" };
  if (s.passed[p]) return { ok: false, reason: "You passed on this lot" };
  if (s.bid.by == null && opener(s) !== p) return { ok: false, reason: `Waiting on ${opener(s)} to open` };
  if (amount <= s.bid.amount) return { ok: false, reason: `Bid must beat $${s.bid.amount}` };
  if (amount < 1) return { ok: false, reason: "Minimum bid is $1" };
  if (amount > maxBid(s, p)) return { ok: false, reason: `Max bid is $${maxBid(s, p)}` };
  if (s.bid.by === p) return { ok: false, reason: "You're already the high bidder" };
  return { ok: true };
}

export function placeBid(s: AuctionState, p: string, amount: number, now: number): AuctionState {
  if (!validateBid(s, p, amount).ok) return s;
  const first = s.bid.by == null;
  const remaining = Math.max(0, (s.deadline ?? now) - now);
  const n: AuctionState = { ...s, bid: { amount, by: p }, deadline: first ? now + s.baseMs : now + Math.max(remaining, s.bumpMs) };
  return lotOver(n) ? closeLot(n, now) : n;
}

/** True when the lot has a high bid and no one else can still beat it: every other player with an open slot has passed or can't afford one more dollar. */
export function lotOver(s: AuctionState): boolean {
  if (s.done || s.deadline == null || s.nominate?.offer || s.bid.by == null) return false;
  const need = s.bid.amount + 1;
  return activePlayers(s)
    .filter((x) => x !== s.bid.by)
    .every((x) => s.passed[x] || maxBid(s, x) < need);
}

function fillRemaining(s: AuctionState): AuctionState {
  let rosters = s.rosters;
  const pool = [...s.leftover, ...s.queue.slice(s.index).filter((id) => !Object.values(s.rosters).flat().some((r) => r.itemId === id))];
  const used = new Set<string>();
  for (const p of s.players) {
    const missing = slotsLeft({ ...s, rosters }, p);
    const picks: { itemId: string; price: number }[] = [];
    for (const id of pool) {
      if (picks.length >= missing) break;
      if (used.has(id)) continue;
      used.add(id);
      picks.push({ itemId: id, price: 0 });
    }
    rosters = { ...rosters, [p]: [...rosters[p]!, ...picks] };
  }
  return { ...s, rosters, done: true, deadline: null };
}

/** Start bidding again after a finished auction got a slot back (a vetoed sale): the next lot, or free fills when the queue is spent. */
export function reopen(s: AuctionState, now: number): AuctionState {
  const n: AuctionState = { ...s, done: false, deadline: null, bid: { amount: 0, by: null }, passed: {}, openTurn: 0 };
  if (n.players.every((p) => slotsLeft(n, p) <= 0)) return { ...n, done: true };
  if (n.index >= n.queue.length) return fillRemaining(n);
  return { ...n, deadline: now + n.openMs, nominate: n.nominate ? { ...n.nominate, offer: rollOffer(n) } : undefined };
}

/** Close the current lot (sold to the high bidder, or unsold) and move to the next. */
function closeLot(s: AuctionState, now: number): AuctionState {
  const itemId = s.queue[s.index]!;
  const by = s.bid.by;
  let rosters = s.rosters;
  let budgets = s.budgets;
  if (by) {
    rosters = { ...rosters, [by]: [...rosters[by]!, { itemId, price: s.bid.amount }] };
    budgets = { ...budgets, [by]: budgets[by]! - s.bid.amount };
  }
  const n: AuctionState = {
    ...s,
    rosters,
    budgets,
    index: s.index + 1,
    bid: { amount: 0, by: null },
    passed: {},
    openTurn: 0,
    lastSold: { itemId, by, price: by ? s.bid.amount : 0 },
    deadline: null,
  };
  if (n.players.every((p) => slotsLeft(n, p) <= 0)) return { ...n, done: true };
  if (n.index >= n.queue.length) return fillRemaining(n);
  return { ...n, deadline: now + n.openMs, nominate: n.nominate ? { ...n.nominate, offer: rollOffer(n) } : undefined };
}

/** "I'm out": concede the lot (or skip your opening turn) so the others can take it. */
export function pass(s: AuctionState, p: string, now: number): AuctionState {
  if (s.nominate?.offer) return s;
  if (s.done || s.deadline == null || slotsLeft(s, p) <= 0 || s.bid.by === p || s.passed[p]) return s;
  if (s.bid.by == null) {
    if (opener(s) !== p) return s;
    const openTurn = s.openTurn + 1;
    if (openTurn >= activePlayers(s).length) return closeLot({ ...s, openTurn }, now); // nobody wanted it
    return { ...s, openTurn, deadline: now + s.openMs };
  }
  const n = { ...s, passed: { ...s.passed, [p]: true } };
  return lotOver(n) ? closeLot(n, now) : n;
}

/** Resolve the current lot if its timer has expired, or right away when nobody else can bid. */
export function settle(s: AuctionState, now: number): AuctionState {
  if (lotOver(s)) return closeLot(s, now);
  if (s.done || s.deadline == null || now < s.deadline) return s;
  if (s.nominate?.offer) {
    const who = nominator(s);
    return who ? nominate(s, who, s.nominate.offer[0]!, now) : s;
  }
  if (s.bid.by == null) {
    const o = opener(s);
    return o ? pass(s, o, now) : closeLot(s, now);
  }
  return closeLot(s, now);
}

export type AiMove = { type: "bid"; amount: number; seed: number } | { type: "pass" };

/** AI decision. `value` is the $ this bot thinks the lot is worth. null = keep waiting. */
export function aiAct(s: AuctionState, p: string, value: number): AiMove | null {
  const [r, seed] = next(s.seed);
  if (s.done || s.deadline == null || slotsLeft(s, p) <= 0 || s.passed[p] || s.bid.by === p) return null;
  const cap = Math.min(Math.round(value), maxBid(s, p));
  if (s.bid.by == null) {
    if (opener(s) !== p) return null;
    if (cap < 1) return { type: "pass" };
    return { type: "bid", amount: Math.max(1, Math.min(cap, Math.round(cap * (0.25 + r * 0.25)))), seed };
  }
  const want = s.bid.amount + 1 + (r > 0.8 ? 1 : 0);
  if (want > cap) return { type: "pass" };
  return { type: "bid", amount: Math.min(want, maxBid(s, p)), seed };
}

/** AI nominator: puts up whichever rolled character it values most. */
export function aiNominate(s: AuctionState, p: string, valueOf: (id: string) => number): string | null {
  const offer = s.nominate?.offer;
  if (!offer || nominator(s) !== p) return null;
  return [...offer].sort((a, b) => valueOf(b) - valueOf(a))[0] ?? null;
}

export const spent = (s: AuctionState, p: string) => s.budget - s.budgets[p]!;
