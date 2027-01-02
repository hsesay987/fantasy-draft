import { beforeEach, describe, expect, it, vi } from "vitest";

const change = { topicId: "superheroes", itemId: "batman", stat: "power", value: 77 };
const power = (c: typeof import("./catalogs")) => c.getCatalog("superheroes").find((i) => i.id === "batman")!.stats.power;

describe("approved stat changes reach the catalogs", () => {
  beforeEach(() => vi.resetModules());

  it("when the list arrives before the catalogs load", async () => {
    (await import("./statOverrideFeed")).feedStatOverrides([change]);
    expect(power(await import("./catalogs"))).toBe(77);
  });

  it("when the catalogs loaded first, and a newer list replaces the old one", async () => {
    const catalogs = await import("./catalogs"), { feedStatOverrides } = await import("./statOverrideFeed");
    const shipped = power(catalogs);
    feedStatOverrides([change]);
    expect(power(catalogs)).toBe(77);
    feedStatOverrides([]);
    expect(power(catalogs)).toBe(shipped);
  });
});
