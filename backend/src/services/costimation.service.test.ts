import { describe, expect, it } from "vitest";
import { cachedCostStore, pickProducts, type CostRow, type CostStore } from "./costimation.service";

const row = (i: number, uses = 0): CostRow => ({ id: `p${i}`, name: `P${i}`, country: "US", countryName: "United States", store: "Walmart", currency: "USD", price: 3, kind: "box", uses });
const fake = (rows: CostRow[]): CostStore & { touched: string[] } => ({
  touched: [],
  async find(where, take) { return rows.filter((r) => (!where.country || r.country === where.country) && (!where.store || r.store === where.store)).slice(0, take); },
  async touch(ids) { this.touched.push(...ids); },
});

describe("pickProducts", () => {
  it("prefers products that were played least", async () => {
    const rows = [...Array.from({ length: 10 }, (_, i) => row(i, 9)), ...Array.from({ length: 5 }, (_, i) => row(100 + i, 0))];
    const got = await pickProducts(fake(rows), { n: 5 });
    expect(got.map((p) => p.id).sort()).toEqual(["p100", "p101", "p102", "p103", "p104"]);
  });
  it("counts the products it hands out as played and hides the counter", async () => {
    const s = fake([row(1), row(2)]);
    const got = await pickProducts(s, { n: 10 });
    expect(s.touched.sort()).toEqual(["p1", "p2"]);
    expect(got[0]).not.toHaveProperty("uses");
  });
  it("caps the size of one request", async () => {
    const rows = Array.from({ length: 700 }, (_, i) => row(i));
    expect((await pickProducts(fake(rows), { n: 9999 })).length).toBe(600);
  });
});

describe("cachedCostStore", () => {
  const counting = (rows: CostRow[]) => {
    const writes: { ids: string[]; by: number }[] = [];
    let finds = 0;
    const base: CostStore = {
      async find(_w, take) { finds++; return rows.slice(0, take).map((r) => ({ ...r })); },
      async touch(ids, by = 1) { writes.push({ ids: [...ids].sort(), by }); },
    };
    return { base, writes, finds: () => finds };
  };

  it("serves repeat reads from memory until readMs passes", async () => {
    let t = 0;
    const c = counting([row(1), row(2)]);
    const s = cachedCostStore(c.base, { readMs: 1000, flushMs: 1000 }, () => t);
    await s.find({}, 10);
    t = 999;
    await s.find({}, 10);
    expect(c.finds()).toBe(1);
    t = 1000;
    await s.find({}, 10);
    expect(c.finds()).toBe(2);
  });

  it("counts plays in memory at once, so the next read already rotates", async () => {
    const c = counting([row(1), row(2)]);
    const s = cachedCostStore(c.base, { readMs: 1000, flushMs: 1000 }, () => 0);
    await s.find({}, 10);
    await s.touch(["p1"]);
    const again = await s.find({}, 10);
    expect(again.find((r) => r.id === "p1")!.uses).toBe(1);
    expect(again.find((r) => r.id === "p2")!.uses).toBe(0);
  });

  it("writes play counts in one batch at most every flushMs, grouped by count", async () => {
    let t = 0;
    const c = counting([row(1), row(2), row(3)]);
    const s = cachedCostStore(c.base, { readMs: 10_000, flushMs: 1000 }, () => t);
    await s.find({}, 10);
    await s.touch(["p1", "p2"]);
    t = 500;
    await s.touch(["p1"]);
    expect(c.writes).toEqual([]);
    t = 1000;
    await s.touch(["p3"]);
    expect(c.writes).toEqual(expect.arrayContaining([{ ids: ["p1"], by: 2 }, { ids: ["p2", "p3"], by: 1 }]));
    expect(c.writes).toHaveLength(2);
  });

  it("keeps unwritten plays on a fresh read", async () => {
    let t = 0;
    const c = counting([row(1)]);
    const s = cachedCostStore(c.base, { readMs: 1000, flushMs: 60_000 }, () => t);
    await s.find({}, 10);
    await s.touch(["p1"]);
    t = 1000;
    const fresh = await s.find({}, 10);
    expect(c.finds()).toBe(2);
    expect(fresh[0].uses).toBe(1);
  });
});
