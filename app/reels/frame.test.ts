import { describe, expect, it } from "vitest";
import { coverRect, pickMime, reelFileName } from "./frame";

describe("reel frame helpers", () => {
  it("prefers mp4, falls back to webm, else null", () => {
    expect(pickMime((t) => t.startsWith("video/mp4"))).toMatchObject({ ext: "mp4" });
    expect(pickMime((t) => t.startsWith("video/webm"))).toMatchObject({ ext: "webm" });
    expect(pickMime(() => false)).toBeNull();
  });
  it("crops a landscape camera frame to the middle of a 9:16 frame", () => {
    expect(coverRect(1280, 720, 720, 1280)).toEqual({ sx: 437.5, sy: 0, sw: 405, sh: 720 });
    expect(coverRect(720, 1280, 720, 1280)).toEqual({ sx: 0, sy: 0, sw: 720, sh: 1280 });
  });
  it("names the file by game and date", () => {
    expect(reelFileName("blind", new Date("2026-12-15T10:00:00Z"), "mp4")).toBe("toppic-blind-2026-12-15.mp4");
  });
});

describe("reel length", () => {
  it("films up to two minutes before the end card", async () => {
    const { FILM_MAX_MS } = await import("./frame");
    expect(FILM_MAX_MS).toBe(120_000);
  });
});
