import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canvasImageUrl, REEL_IMAGE_HOSTS } from "./images";

describe("canvasImageUrl", () => {
  it("routes listed hosts through the image route", () => {
    expect(canvasImageUrl("https://s4.anilist.co/x.png", 256)).toBe("/_next/image?url=https%3A%2F%2Fs4.anilist.co%2Fx.png&w=256&q=75");
  });
  it("refuses other hosts, http and nothing", () => {
    expect(canvasImageUrl("https://evil.example/x.png")).toBeNull();
    expect(canvasImageUrl("http://s4.anilist.co/x.png")).toBeNull();
    expect(canvasImageUrl(null)).toBeNull();
    expect(canvasImageUrl("not a url")).toBeNull();
  });
  it("every host is allowed in next.config.ts", () => {
    const config = readFileSync("next.config.ts", "utf8");
    for (const h of REEL_IMAGE_HOSTS) expect(config).toContain(`"${h}"`);
  });
});
