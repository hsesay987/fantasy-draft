import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveImage } from "../lib/characterImages";
import nba from "../topicDraft/chain/data/nba.json";
import { PAGE, photoOf } from "./photos";

afterEach(() => vi.unstubAllGlobals());

describe("Six Degrees photos", () => {
  it("asks for the exact page, with the right one for a shared name", () => {
    expect(photoOf("LeBron James")).toBe("page:LeBron James");
    expect(photoOf("Eddie Jones")).toBe("page:Eddie Jones (basketball)");
    expect(photoOf("constructor")).toBe("page:constructor");
    const names = new Set((nba.people as [string, string, number, number][]).map((p) => p[1]));
    for (const n of Object.keys(PAGE)) expect(names.has(n), n).toBe(true);
  });
  it("shows nobody rather than the top search hit when the page has no photo", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ query: { pages: { 1: { title: "Lou Hudson" } } } })));
    vi.stubGlobal("fetch", fetch);
    await expect(resolveImage(photoOf("Lou Hudson"))).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
