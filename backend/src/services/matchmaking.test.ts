import { beforeEach, describe, expect, it } from "vitest";
import { _queue, cancel, enqueue, keyOf, poll, settle, takeGroup, WAIT_MS } from "./matchmaking";

const setup = (format = "vote", pool = "icks", pools?: string[]) => ({ format, pool, pools: pools ?? [pool] }) as any;

beforeEach(() => _queue.clear());

describe("matchmaking queue", () => {
  it("keys a queue by game and topics, whatever the topic order", () => {
    expect(keyOf(setup("vote", "icks", ["icks", "ultimatums"]))).toBe(keyOf(setup("vote", "ultimatums", ["ultimatums", "icks"])));
    expect(keyOf(setup("vote"))).not.toBe(keyOf(setup("imposter")));
    expect(keyOf(setup("vote"))).not.toBe(keyOf(setup("vote", "ultimatums")));
  });

  it("says how many wait for the same game, and how many it needs", () => {
    const a = enqueue(setup(), setup(), "Ann", {}, 0);
    expect(poll(a.id, 0)).toEqual({ status: "waiting", waiting: 1, need: 2 });
    enqueue(setup("imposter"), setup("imposter"), "Bo", {}, 0);
    expect(poll(a.id, 0)).toMatchObject({ waiting: 1 });
    const c = enqueue(setup("imposter"), setup("imposter"), "Cy", {}, 0);
    expect(poll(c.id, 0)).toEqual({ status: "waiting", waiting: 2, need: 3 });
  });

  it("groups the oldest players once enough wait, and only once", () => {
    const a = enqueue(setup(), setup(), "Ann", {}, 0);
    expect(takeGroup(a.key, 0)).toBeNull();
    const b = enqueue(setup(), setup(), "Bob", {}, 1);
    const c = enqueue(setup(), setup(), "Cy", {}, 2);
    const g = takeGroup(a.key, 3)!;
    expect(g.map((t) => t.name)).toEqual(["Ann", "Bob"]);
    expect(takeGroup(a.key, 3)).toBeNull();
    expect(poll(c.id, 3)).toMatchObject({ status: "waiting", waiting: 1 });
    expect(poll(b.id, 3)).toEqual({ status: "matching" });
    settle(g, "ROOM1", ["t-ann", "t-bob"]);
    expect(poll(b.id, 4)).toEqual({ status: "matched", code: "ROOM1", token: "t-bob" });
  });

  it("drops a player who stops checking in for 30 seconds", () => {
    const a = enqueue(setup(), setup(), "Ann", {}, 0);
    const b = enqueue(setup(), setup(), "Bob", {}, WAIT_MS + 1);
    expect(poll(a.id, WAIT_MS + 1)).toEqual({ status: "gone" });
    expect(takeGroup(b.key, WAIT_MS + 1)).toBeNull();
  });

  it("keeps one ticket per account, and Cancel leaves the queue", () => {
    const a = enqueue(setup(), setup(), "Tess", { userId: "u1" }, 0);
    const again = enqueue(setup("imposter"), setup("imposter"), "Tess", { userId: "u1" }, 1);
    expect(poll(a.id, 1)).toEqual({ status: "gone" });
    cancel(again.id);
    expect(poll(again.id, 1)).toEqual({ status: "gone" });
  });

  it("puts a group back when its room couldn't be made", () => {
    const a = enqueue(setup(), setup(), "Ann", {}, 0);
    enqueue(setup(), setup(), "Bob", {}, 0);
    const g = takeGroup(a.key, 0)!;
    settle(g, null, []);
    expect(poll(a.id, 1)).toMatchObject({ status: "waiting", waiting: 2 });
  });
});
