import { describe, expect, it } from "vitest";
import { fillDraft, readFillRequest } from "./draftFill";
import type { LLM } from "./judge.service";

const llm = (reply: string, seen: { user?: string } = {}): LLM => ({ complete: async (_s, user) => { seen.user = user; return reply; } });

describe("readFillRequest", () => {
  it("takes a theme, a count and the author's stats", () => {
    expect(readFillRequest({ theme: " 90s sitcoms ", count: 30, stats: ["Funny", "Rewatchable"] })).toEqual({ ok: true, theme: "90s sitcoms", count: 30, stats: ["Funny", "Rewatchable"] });
  });
  it("clamps the count to 8-60 and lets the stats be left out", () => {
    expect(readFillRequest({ theme: "Pizza", count: 500 })).toMatchObject({ ok: true, count: 60, stats: [] });
    expect(readFillRequest({ theme: "Pizza", count: 2 })).toMatchObject({ count: 8 });
  });
  it("refuses a missing theme or more than 6 stats", () => {
    expect(readFillRequest({ theme: " " }).ok).toBe(false);
    expect(readFillRequest({ theme: "x", stats: ["a", "b", "c", "d", "e", "f", "g"] }).ok).toBe(false);
  });
});

describe("fillDraft", () => {
  it("returns editor lines scored on the author's stats", async () => {
    const seen: { user?: string } = {};
    const reply = JSON.stringify({ stats: ["Ignored"], items: [{ name: "Friends", group: "NBC", values: [90, 120] }, { name: "Seinfeld", values: [95, -4] }] });
    const r = await fillDraft(llm(reply, seen), { theme: "90s sitcoms", count: 8, stats: ["Funny", "Rewatchable"] });
    expect(r).toEqual({ ok: true, stats: "Funny, Rewatchable", body: "Friends | NBC | 90 | 100\nSeinfeld | Other | 95 | 0" });
    expect(seen.user).toContain("90s sitcoms");
    expect(seen.user).toContain("Funny, Rewatchable");
  });
  it("takes the model's stat names when the author has none, and drops bad and repeated picks", async () => {
    const reply = "Here you go: " + JSON.stringify({ stats: ["Cheese", "Crunch", "Mess|x"], items: [{ name: "Pepperoni", values: [80, 40, 30] }, { name: "pepperoni", values: [1, 1, 1] }, { name: "", values: [1, 1, 1] }, { name: "Olives", values: [10, 20] }] });
    const r = await fillDraft(llm(reply), { theme: "Pizza toppings", count: 8, stats: [] });
    expect(r).toEqual({ ok: true, stats: "Cheese, Crunch, Mess/x", body: "Pepperoni | 80 | 40 | 30" });
  });
  it("says so when there is no model or the reply is unusable", async () => {
    expect((await fillDraft(null, { theme: "x", count: 8, stats: ["a", "b"] })).ok).toBe(false);
    expect((await fillDraft(llm("no json"), { theme: "x", count: 8, stats: ["a", "b"] })).ok).toBe(false);
    expect((await fillDraft(llm(JSON.stringify({ stats: ["a"], items: [] })), { theme: "x", count: 8, stats: [] })).ok).toBe(false);
  });
});
