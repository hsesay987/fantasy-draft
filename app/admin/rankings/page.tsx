// app/admin/rankings/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, ShieldOff } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { rankApi, type ListCard, type RankHub, type Tuning, type TuningRow } from "../../lib/communityApi";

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

/** Admin only: every ranking's votes, a stat next to how players rank it, and CSV downloads to tune stats with. */
export default function RankingsDataPage() {
  const { user, token } = useAuth();
  const [hub, setHub] = useState<RankHub | null>(null);
  const [topic, setTopic] = useState("");
  const [slug, setSlug] = useState("");
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let live = true;
    rankApi.hub(true).then((r) => { if (!live) return; if (r.ok) setHub(r.data); else setError(r.error); });
    return () => { live = false; };
  }, [user?.isAdmin]);

  const topics = useMemo(() => [...new Map((hub?.stats ?? []).map((l) => [l.topicId!, topicOf(l)])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [hub]);
  const pickedTopic = topic || topics[0]?.[0] || "";
  const stats = (hub?.stats ?? []).filter((l) => l.topicId === pickedTopic);
  const pickedSlug = stats.some((l) => l.slug === slug) ? slug : stats[0]?.slug ?? "";

  useEffect(() => {
    if (!token || !pickedSlug) return;
    let live = true;
    rankApi.tuning(token, pickedSlug).then((r) => { if (!live) return; if (r.ok) setTuning(r.data); else setError(r.error); });
    return () => { live = false; };
  }, [token, pickedSlug]);

  async function download(s: string) {
    if (!token) return;
    const r = await rankApi.csv(token, s);
    if (!r.ok) return setError(r.error);
    save(r.data.csv, r.data.filename);
  }

  if (!user?.isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-foreground">
        <div className="max-w-md space-y-4 text-center"><ShieldOff className="mx-auto h-10 w-10 text-amber-300" /><p className="text-lg font-semibold">Admin access only</p><Link href="/" className="text-secondary underline">Return home</Link></div>
      </main>
    );
  }

  const sel = "mt-1 min-h-10 max-w-full rounded-lg border border-white/10 bg-card px-3 text-sm";
  const btn = "inline-flex min-h-10 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm font-semibold";
  const lists = hub ? [...hub.builtIn, ...hub.categories, ...(hub.stats ?? []).filter((l) => l.votes > 0), ...hub.top].sort((a, b) => b.votes - a.votes) : [];
  const shown = tuning?.list.slug === pickedSlug ? tuning : null;
  const voted = shown ? shown.rows.filter((r) => r.gap != null).length : 0;
  return (
    <main className="min-h-screen p-6 text-foreground">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <Link href="/admin" className="text-sm text-muted-foreground underline">Control Room</Link>
          <h1 className="text-3xl font-bold text-secondary">Rankings data</h1>
          <p className="max-w-[65ch] text-sm text-muted-foreground">Players thumb things up or down in each topic&apos;s stat rankings. Stat tuning puts a stat&apos;s numbers next to where players rank each thing, biggest disagreement first. Changing a stat is still a code change; this page tells you which numbers look wrong.</p>
        </div>
        {error && <p role="alert" className="text-accent">{error}</p>}

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Stat tuning</h2>
          {!hub ? <p className="text-muted-foreground">Loading…</p> : !topics.length ? <p className="text-muted-foreground">No stat rankings yet. They appear after the next API deploy syncs them.</p> : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm">Topic<br /><select className={sel} value={pickedTopic} onChange={(e) => { setTopic(e.target.value); setSlug(""); }}>{topics.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>
                <label className="text-sm">Stat<br /><select className={sel} value={pickedSlug} onChange={(e) => setSlug(e.target.value)}>{stats.map((l) => <option key={l.slug} value={l.slug}>{l.title.split(": ")[0]} ({l.votes} votes)</option>)}</select></label>
                {pickedSlug && <button type="button" onClick={() => download(pickedSlug)} className={btn}><Download className="h-4 w-4" />CSV</button>}
              </div>
              {!shown ? <p className="text-muted-foreground">Loading…</p> : (
                <>
                  <p className="text-sm text-muted-foreground">{shown.stat.best} ({shown.stat.label}). {voted} of {shown.rows.length} have votes; ranks compare only those. <Link href={`/rankings/${shown.list.slug}`} className="underline">Open the ranking</Link></p>
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead className="bg-white/5 text-xs uppercase tracking-wide text-muted-foreground">
                        <tr><th className="p-2">Thing</th><th className="p-2 text-right">Stat</th><th className="p-2 text-right">Stat rank</th><th className="p-2 text-right">Players&apos; rank</th><th className="p-2 text-right">Up / down</th><th className="p-2">Gap</th></tr>
                      </thead>
                      <tbody>
                        {shown.rows.map((r) => (
                          <tr key={r.key} className="border-t border-white/5">
                            <td className="p-2 font-medium">{r.name}</td>
                            <td className="p-2 text-right tabular-nums">{r.value ?? "–"}</td>
                            <td className="p-2 text-right tabular-nums">{r.statRank ?? "–"}</td>
                            <td className="p-2 text-right tabular-nums">{r.communityRank ?? "–"}</td>
                            <td className="p-2 text-right tabular-nums">{r.ups} / {r.downs}</td>
                            <td className={`p-2 ${r.gap && Math.abs(r.gap) >= 3 ? "font-semibold text-amber-300" : "text-muted-foreground"}`}>{sayGap(r)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Every ranking</h2>
          <p className="text-sm text-muted-foreground">Most voted first. Stat rankings with no votes yet are left out. Each CSV has every entry, best first, with its thumbs and score.</p>
          {!hub ? <p className="text-muted-foreground">Loading…</p> : (
            <ul className="divide-y divide-white/5 rounded-xl border border-white/10">
              {lists.map((l) => (
                <li key={l.slug} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span className="min-w-0"><Link href={`/rankings/${l.slug}`} className="font-medium underline-offset-2 hover:underline">{l.title}</Link><span className="block text-xs text-muted-foreground">{l.kind === "player" ? `by ${l.author} · ` : ""}{l.entries} entries · {l.votes} votes</span></span>
                  <button type="button" onClick={() => download(l.slug)} className={btn}><Download className="h-4 w-4" />CSV</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
