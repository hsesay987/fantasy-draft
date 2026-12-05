// In-memory RankStore for tests: the same contract as rankings.store.ts, without a database.
import type { EntryRow, ListRow, RankStore } from "./rankings.service";
import { REVIEW_WHERE } from "./review";

export function memoryRankStore(): RankStore {
  const lists: ListRow[] = [];
  const entries: EntryRow[] = [];
  const votes = new Map<string, 1 | -1>(); // `${entryId}|${userId}`
  const reports = new Set<string>();
  let n = 0;
  const withCount = (l: ListRow): ListRow => ({ ...l, entryCount: entries.filter((e) => e.listId === l.id && !e.hidden).length });
  const find = (id: string) => lists.find((l) => l.id === id);

  return {
    listBySlug: async (slug) => { const l = lists.find((x) => x.slug === slug); return l ? withCount(l) : null; },
    listById: async (id) => { const l = find(id); return l ? withCount(l) : null; },
    entries: async (listId) => entries.filter((e) => e.listId === listId && !e.hidden).map((e) => ({ ...e })),
    entry: async (id) => { const e = entries.find((x) => x.id === id); return e ? { ...e } : null; },
    myVotes: async (listId, userId) => {
      const out: Record<string, 1 | -1> = {};
      for (const e of entries) if (e.listId === listId) { const v = votes.get(`${e.id}|${userId}`); if (v) out[e.id] = v; }
      return out;
    },
    vote: async (entryId, userId, value, score) => {
      const k = `${entryId}|${userId}`;
      if (value === 0) votes.delete(k); else votes.set(k, value);
      const e = entries.find((x) => x.id === entryId)!;
      const mine = [...votes.entries()].filter(([key]) => key.startsWith(`${entryId}|`)).map(([, v]) => v);
      e.ups = mine.filter((v) => v === 1).length;
      e.downs = mine.filter((v) => v === -1).length;
      e.score = score(e.ups, e.downs);
      const l = find(e.listId)!;
      l.votes = [...votes.keys()].filter((key) => entries.some((x) => x.listId === l.id && key.startsWith(`${x.id}|`))).length;
      return { ups: e.ups, downs: e.downs, score: e.score };
    },
    createList: async (row) => {
      const l: ListRow = {
        id: `l${++n}`, slug: row.slug, kind: row.kind, topicId: row.topicId ?? null, authorId: row.authorId ?? null, authorName: row.authorId ? "Ann" : null,
        title: row.title, description: row.description, status: row.status ?? "draft", reports: 0, votes: 0, entryCount: 0, updatedAt: new Date(n), publishedAt: null, mature: false, matureSource: null, reviewedAt: null,
      };
      lists.push(l);
      return withCount(l);
    },
    updateList: async (id, patch) => { const l = find(id)!; Object.assign(l, patch, { updatedAt: new Date(++n) }); return withCount(l); },
    setEntries: async (listId, specs, hideMissing) => {
      const keys = new Set(specs.map((s) => s.key));
      for (let i = entries.length - 1; i >= 0; i--) {
        const e = entries[i]!;
        if (e.listId !== listId || keys.has(e.key)) continue;
        if (hideMissing) e.hidden = true;
        else { entries.splice(i, 1); for (const k of [...votes.keys()]) if (k.startsWith(`${e.id}|`)) { votes.delete(k); find(listId)!.votes--; } }
      }
      specs.forEach((s, sortOrder) => {
        const e = entries.find((x) => x.listId === listId && x.key === s.key);
        const fields = { name: s.name, topicId: s.topicId ?? null, entitySlug: s.entitySlug ?? null, imageQuery: s.imageQuery ?? null, sortOrder, hidden: false };
        if (e) Object.assign(e, fields);
        else entries.push({ id: `e${++n}`, listId, key: s.key, ups: 0, downs: 0, score: 0, ...fields });
      });
    },
    byAuthor: async (authorId) => lists.filter((l) => l.authorId === authorId).map(withCount),
    countByAuthor: async (authorId) => lists.filter((l) => l.authorId === authorId && l.status !== "removed").length,
    browse: async ({ kind, sort, hideReportedAt, take, skip, mature }) =>
      lists.filter((l) => l.kind === kind && l.status === "published" && l.reports < hideReportedAt && (mature || !l.mature))
        .sort((a, b) => (sort === "new" ? (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0) : b.votes - a.votes))
        .slice(skip, skip + take).map(withCount),
    review: async ({ filter, take }) => lists.filter((l) => l.kind === "player" && REVIEW_WHERE[filter](l)).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, take).map(withCount),
    report: async (listId, userId) => {
      const k = `${listId}|${userId}`;
      if (reports.has(k)) return false;
      reports.add(k);
      find(listId)!.reports++;
      return true;
    },
  };
}
