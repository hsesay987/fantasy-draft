// The admin hub's rankings tabs: stat tuning (approve players' numbers into the game) and rankings data (CSVs).
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { rankApi, type ListCard, type RankHub, type StatChangeRow, type Tuning, type TuningRow } from "../../lib/communityApi";

/** Save text as a file: a link to a blob, clicked once. */
function save(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const topicOf = (l: ListCard) => l.title.split(": ").slice(1).join(": ");
const sayGap = (r: TuningRow) => r.gap == null ? "No votes yet" : r.gap === 0 ? "Agrees" : `Players rank it ${Math.abs(r.gap)} ${r.gap > 0 ? "higher" : "lower"}`;
const sel = "mt-1 min-h-10 max-w-full rounded-lg border border-white/10 bg-card px-3 text-sm";
const btn = "inline-flex min-h-10 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm font-semibold";

/** Every ranking, with the stat rankings among them (admins see 18+ lists too). */
function useHub(enabled: boolean) {
  const [hub, setHub] = useState<RankHub | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    rankApi.hub(true).then((r) => { if (!live) return; if (r.ok) setHub(r.data); else setError(r.error); });
    return () => { live = false; };
  }, [enabled]);
  return { hub, error };
}

async function download(token: string, slug: string, onError: (e: string) => void) {
  const r = await rankApi.csv(token, slug);
  if (!r.ok) return onError(r.error);
  save(r.data.csv, r.data.filename);
}

/**
 * A stat next to how players rank each thing. The suggestion is the number that would put a thing where players rank it.
 * Approving a number puts it live in every game within a couple of minutes; Undo puts back the number it shipped with.
 */
export function StatTuningTab({ token }: { token: string }) {
  const { hub, error: hubError } = useHub(true);
  const [topic, setTopic] = useState("");
  const [slug, setSlug] = useState("");
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [changes, setChanges] = useState<StatChangeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const topics = useMemo(() => [...new Map((hub?.stats ?? []).map((l) => [l.topicId!, topicOf(l)])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [hub]);
  const pickedTopic = topic || topics[0]?.[0] || "";
  const stats = (hub?.stats ?? []).filter((l) => l.topicId === pickedTopic);
  const pickedSlug = stats.some((l) => l.slug === slug) ? slug : stats[0]?.slug ?? "";

  useEffect(() => {
    if (!pickedSlug) return;
    let live = true;
    rankApi.tuning(token, pickedSlug).then((r) => { if (!live) return; if (r.ok) setTuning(r.data); else setError(r.error); });
    return () => { live = false; };
  }, [token, pickedSlug]);

  useEffect(() => {
    let live = true;
    rankApi.statChanges(token).then((r) => { if (live && r.ok) setChanges(r.data.changes); });
    return () => { live = false; };
  }, [token]);

  async function act(r: TuningRow, value: number | null) {
    setError(null);
    const res = value == null ? await rankApi.undoStat(token, pickedSlug, r.key) : await rankApi.approveStat(token, pickedSlug, r.key, value);
    if (!res.ok) return setError(res.error);
    const next = res.data.row;
    // The thing's stat rank moves, so others' ranks may too: reload the table and the record.
    const fresh = await rankApi.tuning(token, pickedSlug);
    if (fresh.ok) setTuning(fresh.data);
    else if (next) setTuning((t) => t && { ...t, rows: t.rows.map((x) => (x.key === next.key ? next : x)) });
    const h = await rankApi.statChanges(token);
    if (h.ok) setChanges(h.data.changes);
  }

  const shown = tuning?.list.slug === pickedSlug ? tuning : null;
  const voted = shown ? shown.rows.filter((r) => r.gap != null).length : 0;
  return (
    <div className="space-y-6">
      <p className="max-w-[65ch] text-sm text-muted-foreground">Players thumb things up or down in each topic&apos;s stat rankings. This puts the stat&apos;s numbers next to where players rank each thing, biggest disagreement first. The suggested number would put it where players rank it. Approve sets that number (or one you type) in every game within two minutes. Undo puts back the number it shipped with. Every change is recorded below.</p>
      {(error || hubError) && <p role="alert" className="text-accent">{error || hubError}</p>}
      {!hub ? <p className="text-muted-foreground">Loading…</p> : !topics.length ? <p className="text-muted-foreground">No stat rankings yet. They appear after the next API deploy syncs them.</p> : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Topic<br /><select className={sel} value={pickedTopic} onChange={(e) => { setTopic(e.target.value); setSlug(""); }}>{topics.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>
            <label className="text-sm">Stat<br /><select className={sel} value={pickedSlug} onChange={(e) => setSlug(e.target.value)}>{stats.map((l) => <option key={l.slug} value={l.slug}>{l.title.split(": ")[0]} ({l.votes} votes)</option>)}</select></label>
            {pickedSlug && <button type="button" onClick={() => download(token, pickedSlug, setError)} className={btn}><Download className="h-4 w-4" />CSV</button>}
          </div>
          {!shown ? <p className="text-muted-foreground">Loading…</p> : (
            <>
              <p className="text-sm text-muted-foreground">{shown.stat.best} ({shown.stat.label}). {voted} of {shown.rows.length} have votes; ranks compare only those. <Link href={`/rankings/${shown.list.slug}`} className="underline">Open the ranking</Link></p>
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-white/5 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr><th className="p-2">Thing</th><th className="p-2 text-right">Stat</th><th className="p-2 text-right">Stat rank</th><th className="p-2 text-right">Players&apos; rank</th><th className="p-2 text-right">Up / down</th><th className="p-2">Gap</th><th className="p-2">Change</th></tr>
                  </thead>
                  <tbody>{shown.rows.map((r) => <TuneRow key={`${r.key}:${r.value}`} r={r} onAct={(v) => act(r, v)} />)}</tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
      <section className="space-y-2">
        <h3 className="text-lg font-semibold">Changes made</h3>
        {!changes ? <p className="text-muted-foreground">Loading…</p> : !changes.length ? <p className="text-sm text-muted-foreground">No stat has been changed yet.</p> : (
          <ul className="divide-y divide-white/5 rounded-xl border border-white/10 text-sm">
            {changes.slice(0, 50).map((c, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 p-2">
                <span><span className="font-medium">{c.name}</span> · {c.stat}: {c.to == null ? `${c.from}, put back to ${c.base ?? "the shipped number"}` : `${c.from} to ${c.to}`}</span>
                <span className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TuneRow({ r, onAct }: { r: TuningRow; onAct: (value: number | null) => Promise<void> }) {
  const [draft, setDraft] = useState(String(r.suggested ?? r.value ?? ""));
  const [busy, setBusy] = useState(false);
  const n = Number(draft);
  const valid = draft.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 100 && Math.round(n) !== r.value;
  const run = async (v: number | null) => { setBusy(true); try { await onAct(v); } finally { setBusy(false); } };
  return (
    <tr className="border-t border-white/5 align-middle">
      <td className="p-2 font-medium">{r.name}{r.changed && <span className="ml-2 rounded bg-primary/30 px-1.5 py-0.5 text-xs font-semibold text-secondary">Changed</span>}</td>
      <td className="p-2 text-right tabular-nums">{r.value ?? "–"}{r.changed && r.base != null && <span className="block text-xs text-muted-foreground">was {r.base}</span>}</td>
      <td className="p-2 text-right tabular-nums">{r.statRank ?? "–"}</td>
      <td className="p-2 text-right tabular-nums">{r.communityRank ?? "–"}</td>
      <td className="p-2 text-right tabular-nums">{r.ups} / {r.downs}</td>
      <td className={`p-2 ${r.gap && Math.abs(r.gap) >= 3 ? "font-semibold text-amber-300" : "text-muted-foreground"}`}>{sayGap(r)}{r.suggested != null && <span className="block text-xs text-muted-foreground">Suggested {r.suggested}</span>}</td>
      <td className="p-2">
        <span className="flex flex-wrap items-center gap-2">
          <input aria-label={`New ${r.name} number`} inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-10 w-16 rounded-lg border border-white/10 bg-card px-2 text-right tabular-nums" />
          <button type="button" disabled={!valid || busy} onClick={() => run(Math.round(n))} className="min-h-10 rounded-lg bg-primary px-3 text-sm font-semibold text-white disabled:opacity-40">Approve</button>
          {r.changed && <button type="button" disabled={busy} onClick={() => run(null)} className="min-h-10 rounded-lg bg-white/10 px-3 text-sm font-semibold disabled:opacity-40">Undo</button>}
        </span>
      </td>
    </tr>
  );
}

/** Every ranking's votes, most voted first, each as a CSV download. */
export function RankingsDataTab({ token }: { token: string }) {
  const { hub, error: hubError } = useHub(true);
  const [error, setError] = useState<string | null>(null);
  const lists = hub ? [...hub.builtIn, ...hub.categories, ...(hub.stats ?? []).filter((l) => l.votes > 0), ...hub.top].filter((l, i, all) => all.findIndex((x) => x.slug === l.slug) === i).sort((a, b) => b.votes - a.votes) : [];
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Most voted first. Stat rankings with no votes yet are left out. Each CSV has every entry, best first, with its thumbs and score.</p>
      {(error || hubError) && <p role="alert" className="text-accent">{error || hubError}</p>}
      {!hub ? <p className="text-muted-foreground">Loading…</p> : (
        <ul className="divide-y divide-white/5 rounded-xl border border-white/10">
          {lists.map((l) => (
            <li key={l.slug} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span className="min-w-0"><Link href={`/rankings/${l.slug}`} className="font-medium underline-offset-2 hover:underline">{l.title}</Link><span className="block text-xs text-muted-foreground">{l.kind === "player" ? `by ${l.author} · ` : ""}{l.entries} entries · {l.votes} votes</span></span>
              <button type="button" onClick={() => download(token, l.slug, setError)} className={btn}><Download className="h-4 w-4" />CSV</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
