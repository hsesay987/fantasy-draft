import { describe, expect, it, vi } from "vitest";
import { memoByKey, memoFor } from "./memo";

describe("memoFor", () => {
  it("loads once, then serves the copy until it is older than maxAge", async () => {
    let t = 0;
    const load = vi.fn(async () => t);
    const get = memoFor(load, 1000, () => t);
    expect(await get()).toBe(0);
    t = 999;
    expect(await get()).toBe(0);
    expect(load).toHaveBeenCalledTimes(1);
    t = 1000;
    expect(await get()).toBe(1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one load between callers that arrive together", async () => {
    let release!: (v: string) => void;
    const load = vi.fn(() => new Promise<string>((r) => { release = r; }));
    const get = memoFor(load, 1000);
    const a = get();
    const b = get();
    release("x");
    expect(await a).toBe("x");
    expect(await b).toBe("x");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("forgets a failed load so the next call tries again", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValueOnce("ok");
    const get = memoFor(load, 1000);
    await expect(get()).rejects.toThrow("db down");
    expect(await get()).toBe("ok");
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("memoFor clear", () => {
  it("reads fresh on the next call after clear", async () => {
    const load = vi.fn(async () => "x");
    const get = memoFor(load, 1000);
    await get(); get.clear(); await get();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("memoByKey", () => {
  it("keeps a separate copy per key until it is older than maxAge", async () => {
    let t = 0;
    const load = vi.fn(async (k: string) => `${k}@${t}`);
    const get = memoByKey(load, 1000, { now: () => t });
    expect(await get("a")).toBe("a@0");
    expect(await get("b")).toBe("b@0");
    t = 500;
    expect(await get("a")).toBe("a@0");
    expect(load).toHaveBeenCalledTimes(2);
    t = 1000;
    expect(await get("a")).toBe("a@1000");
  });

  it("drops one key, or all of them, on clear", async () => {
    const load = vi.fn(async (k: string) => k);
    const get = memoByKey(load, 1000);
    await get("a"); await get("b");
    get.clear("a");
    await get("a"); await get("b");
    expect(load).toHaveBeenCalledTimes(3);
    get.clear();
    await get("b");
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("holds at most max keys, dropping the oldest first", async () => {
    const load = vi.fn(async (k: string) => k);
    const get = memoByKey(load, 1000, { max: 2 });
    await get("a"); await get("b"); await get("c");
    await get("b"); await get("c");
    expect(load).toHaveBeenCalledTimes(3);
    await get("a");
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("forgets a failed load so the next call tries again", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValueOnce("ok");
    const get = memoByKey(load, 1000);
    await expect(get("a")).rejects.toThrow("db down");
    expect(await get("a")).toBe("ok");
  });
});
