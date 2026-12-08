import crypto from "crypto";
import type { GameSetup } from "../shared/play/types";
import { MIN_PLAYERS, type Joiner } from "./playRooms";

/**
 * Online matchmaking: players wait in a queue for one game (format plus topics). Once enough wait for it, the route
 * takes the oldest of them as a group, makes an unlisted room and starts it. Waiting players poll; anyone who stops
 * for WAIT_MS leaves the queue. Everything lives in memory, like the rooms themselves.
 */
export const WAIT_MS = 30_000;
/** How long a matched ticket keeps its room, for a player whose next poll is late. */
const MATCHED_MS = 120_000;

export type Ticket = {
  id: string;
  key: string;
  need: number;
  /** The setup as the player sent it, for making the room. */
  raw: unknown;
  name: string;
  who: Joiner;
  joinedAt: number;
  seenAt: number;
  state: "waiting" | "matching" | "matched";
  match?: { code: string; token: string };
};
export type PollResult =
  | { status: "waiting"; waiting: number; need: number }
  | { status: "matching" }
  | { status: "matched"; code: string; token: string }
  | { status: "gone" };

export const _queue = new Map<string, Ticket>();

export const keyOf = (s: Pick<GameSetup, "format" | "pool" | "pools">) => `${s.format}|${[...(s.pools?.length ? s.pools : [s.pool])].sort().join(",")}`;
export const needFor = (format: GameSetup["format"]) => MIN_PLAYERS[format] ?? 2;

function prune(now: number) {
  for (const [id, t] of _queue) {
    if (t.state === "waiting" && now - t.seenAt > WAIT_MS) _queue.delete(id);
    else if (t.state === "matched" && now - t.seenAt > MATCHED_MS) _queue.delete(id);
  }
}
const waitingFor = (key: string) => [..._queue.values()].filter((t) => t.key === key && t.state === "waiting");

/** Join the queue. A player with an account holds one ticket at a time, so a second search replaces the first. */
export function enqueue(clean: Pick<GameSetup, "format" | "pool" | "pools">, raw: unknown, name: string, who: Joiner, now: number): Ticket {
  prune(now);
  if (who.userId) for (const [id, t] of _queue) if (t.who.userId === who.userId && t.state === "waiting") _queue.delete(id);
  const t: Ticket = { id: crypto.randomBytes(12).toString("hex"), key: keyOf(clean), need: needFor(clean.format), raw, name, who, joinedAt: now, seenAt: now, state: "waiting" };
  _queue.set(t.id, t);
  return t;
}

/** A waiting player checks in: keeps their place and hears how many wait, or gets their room. */
export function poll(id: string, now: number): PollResult {
  prune(now);
  const t = _queue.get(id);
  if (!t) return { status: "gone" };
  t.seenAt = now;
  if (t.state === "matched") return { status: "matched", code: t.match!.code, token: t.match!.token };
  if (t.state === "matching") return { status: "matching" };
  return { status: "waiting", waiting: waitingFor(t.key).length, need: t.need };
}

export const cancel = (id: string) => {
  const t = _queue.get(id);
  if (t && t.state === "waiting") _queue.delete(id);
};

/** The oldest players waiting for this game, once there are enough of them. They stop waiting until settled. */
export function takeGroup(key: string, now: number): Ticket[] | null {
  prune(now);
  const all = waitingFor(key).sort((a, b) => a.joinedAt - b.joinedAt);
  const need = all[0]?.need ?? 2;
  if (all.length < need) return null;
  const group = all.slice(0, need);
  for (const t of group) t.state = "matching";
  return group;
}

/** Hand each player their seat in the new room, or put the group back in the queue when no room could be made. */
export function settle(group: Ticket[], code: string | null, tokens: (string | undefined)[]) {
  group.forEach((t, i) => {
    const token = tokens[i];
    if (code && token) {
      t.state = "matched";
      t.match = { code, token };
    } else if (code) {
      _queue.delete(t.id); // this player couldn't take a seat; the room plays without them
    } else t.state = "waiting";
  });
}
