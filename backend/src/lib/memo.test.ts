import { describe, expect, it, vi } from "vitest";
import { memoFor } from "./memo";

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
