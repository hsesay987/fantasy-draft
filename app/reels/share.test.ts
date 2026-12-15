import { describe, expect, it } from "vitest";
import { shareMode } from "./share";

describe("shareMode", () => {
  it("shares when the browser takes files, else downloads", () => {
    const f = new File(["x"], "a.mp4", { type: "video/mp4" });
    expect(shareMode({ canShare: () => true }, f)).toBe("share");
    expect(shareMode({ canShare: () => false }, f)).toBe("download");
    expect(shareMode({}, f)).toBe("download");
  });
});
