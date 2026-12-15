import { describe, expect, it } from "vitest";
import { reelFallback } from "./fallback";

describe("reelFallback", () => {
  it("explains each camera failure and always offers the replay", () => {
    expect(reelFallback("NotAllowedError")).toMatchObject({ replay: true, message: expect.stringContaining("blocked") });
    expect(reelFallback("NotFoundError")).toMatchObject({ replay: true, message: expect.stringContaining("No camera") });
    expect(reelFallback("NotReadableError")).toMatchObject({ replay: true, message: expect.stringContaining("another app") });
    expect(reelFallback("NoRecorder")).toMatchObject({ replay: false, message: expect.stringContaining("can't make videos") });
    expect(reelFallback("Weird")).toMatchObject({ replay: true });
  });
});
