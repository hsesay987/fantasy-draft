// Costimation product bank: shelf products with typical prices, filled offline from Open Prices (scripts/ingestPrices.ts).
// A game reads from this table only; it never calls Open Prices.
export type CostProductDto = {
  id: string; name: string; brand?: string; quantity?: string; category?: string; imageUrl?: string;
  country: string; countryName: string; store: string; currency: string; price: number; kind: string;
};

export type CostRow = CostProductDto & { uses: number };

export interface CostStore {
  find(where: { country?: string; store?: string }, take: number): Promise<CostRow[]>;
  touch(ids: string[], by?: number): Promise<void>;
}

/** Up to `n` products, least-played first so the bank rotates, shuffled within that so games differ. */
export async function pickProducts(store: CostStore, opts: { country?: string; store?: string; n?: number }, rand = Math.random): Promise<CostProductDto[]> {
  const n = Math.max(1, Math.min(opts.n ?? 400, 600));
  const rows = await store.find({ country: opts.country, store: opts.store }, n * 3);
  const sorted = [...rows].map((r) => ({ r, k: r.uses + rand() * 3 })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.r);
  await store.touch(sorted.map((r) => r.id));
  return sorted.map(({ uses: _uses, ...p }) => p);
}

// Loaded on first use so importing this file (and its tests) never needs a database connection.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const db = () => require("../lib/prisma").default as typeof import("../lib/prisma").default;

export const prismaCostStore: CostStore = {
  async find(where, take) {
    const rows = await db().costProduct.findMany({ where: { ...(where.country ? { country: where.country } : {}), ...(where.store ? { store: where.store } : {}) }, orderBy: { uses: "asc" }, take });
    return rows.map((r) => ({
      id: r.id, name: r.name, brand: r.brand ?? undefined, quantity: r.quantity ?? undefined, category: r.category ?? undefined, imageUrl: r.imageUrl ?? undefined,
      country: r.country, countryName: r.countryName, store: r.store, currency: r.currency, price: r.price, kind: r.kind, uses: r.uses,
    }));
  },
  async touch(ids, by = 1) {
    if (ids.length) await db().costProduct.updateMany({ where: { id: { in: ids } }, data: { uses: { increment: by } } });
  },
};

// Wraps a store so a game start costs no database work most of the time: reads are
// kept in memory for readMs, and play counts are added to the copy at once (so the
// next game already rotates) but written in one batch at most every flushMs, on the
// next play after that. Counts not yet written when the server restarts are lost;
// they only steer rotation.
export function cachedCostStore(base: CostStore, opts = { readMs: 10 * 60_000, flushMs: 5 * 60_000 }, now = () => Date.now()): CostStore {
  const reads = new Map<string, { at: number; rows: CostRow[] }>();
  const pending = new Map<string, number>();
  let flushedAt = now();

  async function flush() {
    if (!pending.size) return;
    const byCount = new Map<number, string[]>();
    for (const [id, n] of pending) byCount.set(n, [...(byCount.get(n) ?? []), id]);
    const batch = new Map(pending);
    pending.clear();
    try {
      for (const [n, ids] of byCount) await base.touch(ids, n);
    } catch (e) {
      for (const [id, n] of batch) pending.set(id, (pending.get(id) ?? 0) + n);
      console.error("Costimation play counts not saved", e);
    }
  }

  return {
    async find(where, take) {
      const key = `${where.country ?? ""}|${where.store ?? ""}|${take}`;
      const hit = reads.get(key);
      if (hit && now() - hit.at < opts.readMs) return hit.rows.map((r) => ({ ...r }));
      const rows = (await base.find(where, take)).map((r) => ({ ...r, uses: r.uses + (pending.get(r.id) ?? 0) }));
      reads.set(key, { at: now(), rows });
      return rows.map((r) => ({ ...r }));
    },
    async touch(ids, by = 1) {
      const set = new Set(ids);
      for (const id of set) pending.set(id, (pending.get(id) ?? 0) + by);
      for (const { rows } of reads.values()) for (const r of rows) if (set.has(r.id)) r.uses += by;
      if (now() - flushedAt >= opts.flushMs) {
        flushedAt = now();
        await flush();
      }
    },
  };
}

export const cachedPrismaCostStore = cachedCostStore(prismaCostStore);
