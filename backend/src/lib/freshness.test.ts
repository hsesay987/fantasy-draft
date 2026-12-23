import { describe, expect, it, vi } from "vitest";
import { refresher } from "./freshness";

describe("refresher", () => {
  it("loads on first use, then only once the copy is older than maxAge", async () => {
    let t = 0;
    const load = vi.fn(async () => {});
    const fresh = refresher(load, 60_000, () => t);
    await fresh();
    expect(load).toHaveBeenCalledTimes(1);
    t = 59_999; await fresh();
    expect(load).toHaveBeenCalledTimes(1);
    t = 60_000; await fresh();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("never loads while nothing asks: idle time costs no queries", async () => {
    let t = 0;
    const load = vi.fn(async () => {});
    refresher(load, 60_000, () => t);
    t = 10 * 60 * 60_000;
    expect(load).not.toHaveBeenCalled();
  });

  it("runs one load at a time when many requests arrive together", async () => {
    let finish!: () => void;
    const load = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    let t = 0;
    const fresh = refresher(load, 1, () => t);
    const a = fresh(); t = 5; const b = fresh();
    expect(load).toHaveBeenCalledTimes(1);
    finish(); await Promise.all([a, b]);
  });

  it("a failed load waits maxAge before trying again, and never throws", async () => {
    let t = 0;
    const load = vi.fn(async () => { throw new Error("db down"); });
    const fresh = refresher(load, 60_000, () => t, () => {});
    await expect(fresh()).resolves.toBeUndefined();
    t = 1_000; await fresh();
    expect(load).toHaveBeenCalledTimes(1);
    t = 60_000; await fresh();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
