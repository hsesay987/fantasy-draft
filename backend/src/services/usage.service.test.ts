import { describe, expect, it } from "vitest";
import { capMessage, consume, memoryUsageStore, subjectOf, usageOf } from "./usage.service";
import { isPro, limitsFor, proOnlySetup, tierOf, unlocked } from "../shared/topicDraft/plans";

describe("usage caps", () => {
  it("lets a guest start 5 games a day, then says no until tomorrow", async () => {
    const store = memoryUsageStore();
    const day1 = new Date("2026-12-04T10:00:00Z"), day2 = new Date("2026-12-05T01:00:00Z");
    const results = [];
    for (let i = 0; i < 6; i++) results.push((await consume(store, "g:abcdefgh", "guest", "game", day1, true)).ok);
    expect(results).toEqual([true, true, true, true, true, false]);
    expect((await consume(store, "g:abcdefgh", "guest", "game", day2, true)).ok).toBe(true);
  });

  it("never caps Pro and never lets a guest create", async () => {
    const store = memoryUsageStore();
    for (let i = 0; i < 50; i++) expect((await consume(store, "u:p", "pro", "game")).ok).toBe(true);
    const guest = await consume(store, "g:abcdefgh", "guest", "creation");
    expect(guest.ok).toBe(false);
    expect(capMessage(guest)).toMatch(/Sign in/);
  });

  it("gives a free account one creation a month", async () => {
    const store = memoryUsageStore();
    const nov = new Date("2026-11-30T12:00:00Z"), dec = new Date("2026-12-01T12:00:00Z");
    expect((await consume(store, "u:f", "free", "creation", nov, true)).ok).toBe(true);
    expect((await consume(store, "u:f", "free", "creation", nov, true)).ok).toBe(false);
    expect((await consume(store, "u:f", "free", "creation", dec, true)).ok).toBe(true);
    expect((await usageOf(store, "u:f", "free", dec, true)).creation).toEqual({ used: 1, limit: 1 });
  });

  it("keeps accounts, guest ids and bare IPs apart", () => {
    expect(subjectOf("abc", "guest-123456", "1.2.3.4")).toBe("u:abc");
    expect(subjectOf(undefined, "guest-123456", "1.2.3.4")).toBe("g:guest-123456");
    expect(subjectOf(undefined, "bad id!", "1.2.3.4")).toBe("ip:1.2.3.4");
  });
});

describe("plans", () => {
  it("treats founders, admins and live subscriptions as Pro", () => {
    expect(tierOf(null)).toBe("guest");
    expect(tierOf({ isFounder: true })).toBe("pro");
    expect(tierOf({ subscriptionTier: "monthly", subscriptionEnds: new Date(Date.now() + 1e6) })).toBe("pro");
    expect(tierOf({ subscriptionTier: "monthly", subscriptionEnds: new Date(Date.now() - 1e6) })).toBe("free");
    expect(isPro({ isAdmin: true })).toBe(true);
  });

  it("names the party settings that need a Pro host", () => {
    expect(proOnlySetup({ pools: ["films"] })).toBeNull();
    expect(proOnlySetup({ pools: ["films", "shows"] })).toMatch(/Pro/);
    expect(proOnlySetup({ custom: { slug: "x" } })).toMatch(/Pro/);
  });

  it("before Pro is on sale, uncaps everyone but still counts their uses", async () => {
    const store = memoryUsageStore();
    for (let i = 0; i < 20; i++) expect((await consume(store, "g:abcdefgh", "guest", "game", undefined, false)).ok).toBe(true);
    expect((await usageOf(store, "g:abcdefgh", "guest", undefined, false)).game).toEqual({ used: 20, limit: null });
    expect((await consume(store, "u:f", "free", "creation", undefined, false)).ok).toBe(true);
    expect((await consume(store, "u:f", "free", "creation", undefined, false)).ok).toBe(true);
    expect((await consume(store, "g:abcdefgh", "guest", "creation", undefined, false)).ok).toBe(false);
  });

  it("keeps the sign-in gates before Pro is on sale and opens the paid perks", () => {
    const guest = limitsFor("guest", false), free = limitsFor("free", false);
    expect(guest).toMatchObject({ game: Infinity, archiveDays: Infinity, partyControls: true, retry: 1, creation: 0, vote: false, avatar: false, publicRooms: false, saveStats: false });
    expect(free).toMatchObject({ game: Infinity, creation: Infinity, partyControls: true, vote: true });
    expect(limitsFor("free", true).game).toBe(15);
    expect(unlocked({}, false)).toBe(true);
    expect(unlocked({}, true)).toBe(false);
    expect(unlocked({ isFounder: true }, true)).toBe(true);
  });
});
