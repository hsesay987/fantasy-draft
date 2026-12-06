// Postgres storage for approved stat changes (see statTuning.service.ts for the rules).
import prisma from "../lib/prisma";
import type { StatStore } from "./statTuning.service";

export const prismaStatStore: StatStore = {
  list: () => prisma.statOverride.findMany({ select: { topicId: true, itemId: true, stat: true, value: true } }),
  set: async (o, byId) => {
    const key = { topicId_itemId_stat: { topicId: o.topicId, itemId: o.itemId, stat: o.stat } };
    await prisma.statOverride.upsert({ where: key, create: { ...o, setById: byId }, update: { value: o.value, setById: byId } });
  },
  clear: async (topicId, itemId, stat) => (await prisma.statOverride.deleteMany({ where: { topicId, itemId, stat } })).count > 0,
  log: async (c) => { await prisma.statChange.create({ data: c }); },
  changes: (take) => prisma.statChange.findMany({ orderBy: { createdAt: "desc" }, take }),
};

/** Load the approved changes now and every few minutes, so every server runs the same numbers. */
export function startStatRefresh(refresh: () => Promise<void>, everyMs = 2 * 60_000) {
  const run = () => refresh().catch((e) => console.error("Stat changes load failed", e));
  run();
  const t = setInterval(run, everyMs);
  t.unref?.();
  return t;
}
