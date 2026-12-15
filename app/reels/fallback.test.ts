import { describe, expect, it } from "vitest";
import { reelFallback } from "./fallback";

describe("reelFallback", () => {
  it("explains each camera failure", () => {
    expect(reelFallback("NotAllowedError")).toContain("blocked");
    expect(reelFallback("NotFoundError")).toContain("No camera");
    expect(reelFallback("NotReadableError")).toContain("another app");
    expect(reelFallback("NoRecorder")).toContain("can't make videos");
    expect(reelFallback("Weird")).toContain("didn't start");
  });
});
