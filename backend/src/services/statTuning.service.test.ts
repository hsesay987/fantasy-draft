import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as R from "./rankings.service";
import * as T from "./statTuning.service";
import { memoryRankStore } from "./rankings.memory";
import { builtInLists } from "../shared/topicDraft/rankings";
import { applyStatOverrides } from "../shared/topicDraft/statOverrides";
import { getCatalog } from "../shared/topicDraft/catalogs";

const must = <X>(r: X | { ok: false; error: string }): X => { if ((r as { ok?: boolean }).ok === false) throw new Error((r as { error: string }).error); return r as X; };
const SLUG = "stat-superheroes-power";
const ids = ["superman", "batman", "wonder-woman", "the-flash", "aquaman", "cyborg"];
const power = (id: string) => getCatalog("superheroes").find((i) => i.id === id)!.stats.power;

let ranks: R.RankStore, stats: T.StatStore;
beforeEach(async () => {
  ranks = memoryRankStore();
  stats = T.memoryStatStore();
  const l = builtInLists().find((x) => x.slug === SLUG)!;
  await R.syncBuiltIns(ranks, [{ ...l, entries: l.entries.filter((e) => ids.includes(e.key)) }]);
  const open = must(await R.open(ranks, SLUG));
  const id = (k: string) => open.entries.find((e) => e.key === k)!.id;
  for (let i = 0; i < 5; i++) must(await R.vote(ranks, id("batman"), `v${i}`, 1));
  must(await R.vote(ranks, id("superman"), "v9", -1));
});
afterEach(() => applyStatOverrides([]));

describe("admin-approved stat tuning", () => {
  it("suggests the number that would put a thing where players rank it", async () => {
    const t = must(await T.tuningView(ranks, stats, SLUG));
    // Players rank Batman first of the two voted; first place on the stat is Superman's 95.
    expect(t.rows.find((r) => r.key === "batman")).toMatchObject({ value: 30, base: 30, suggested: 95, changed: false });
    expect(t.rows.find((r) => r.key === "superman")).toMatchObject({ suggested: 30 });
    expect(t.rows.find((r) => r.key === "cyborg")).toMatchObject({ suggested: null });
  });

  it("an approved change goes live in the game, is logged, and can be undone", async () => {
    const r = must(await T.approve(ranks, stats, SLUG, "batman", 55, "admin1"));
    expect(r.row).toMatchObject({ key: "batman", value: 55, base: 30, changed: true });
    expect(power("batman")).toBe(55);
    expect(await stats.list()).toEqual([{ topicId: "superheroes", itemId: "batman", stat: "power", value: 55 }]);
    must(await T.approve(ranks, stats, SLUG, "batman", 60, "admin1"));
    expect(power("batman")).toBe(60);
    const u = must(await T.undo(ranks, stats, SLUG, "batman", "admin1"));
    expect(u.row).toMatchObject({ value: 30, changed: false });
    expect(power("batman")).toBe(30);
    expect((await T.history(stats)).changes.map((c) => [c.from, c.to, c.base])).toEqual([[60, null, 30], [55, 60, 30], [30, 55, 30]]);
  });

  it("refuses bad numbers, things not on the list, and lists that aren't stat rankings", async () => {
    expect(await T.approve(ranks, stats, SLUG, "batman", 140, "a")).toMatchObject({ ok: false, status: 400 });
    expect(await T.approve(ranks, stats, SLUG, "nobody", 50, "a")).toMatchObject({ ok: false, status: 400 });
    expect(await T.approve(ranks, stats, "games", "batman", 50, "a")).toMatchObject({ ok: false, status: 404 });
    expect(await T.undo(ranks, stats, SLUG, "cyborg", "a")).toMatchObject({ ok: false, status: 404 });
    expect(power("batman")).toBe(30);
  });

  it("loads saved changes into the catalogs, as a fresh server does on start", async () => {
    await stats.set({ topicId: "superheroes", itemId: "cyborg", stat: "power", value: 12 }, "a");
    await T.refresh(stats);
    expect(power("cyborg")).toBe(12);
  });
});
