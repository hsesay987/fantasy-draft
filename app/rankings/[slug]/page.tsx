"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Flag, ListOrdered, ThumbsDown, ThumbsUp } from "lucide-react";
import { PageHeader, PageShell } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { rankApi, type ListCard, type RankEntry } from "../../lib/communityApi";
import { EntryPicture } from "../parts";
import { MatureGate, useShowMature } from "../../community/mature";
import { thumbsAfter } from "../../lib/optimistic";

const REASONS = [["offensive", "Offensive"], ["spam", "Spam"], ["copied", "Copied"], ["other", "Something else"]] as const;

/** One ranking. Entries keep their place while you vote so the list doesn't jump; it re-sorts next time it opens. */
export default function RankingPage() {
  const { slug } = useParams<{ slug: string }>();
  const path = usePathname();
  const { user, token } = useAuth();
  const [list, setList] = useState<(ListCard & { mine: boolean }) | null>(null);
  const [entries, setEntries] = useState<RankEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [needSignIn, setNeedSignIn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [showMature, setShowMature] = useShowMature();

  useEffect(() => {
    let live = true;
    rankApi.open(slug, token).then((r) => {
      if (!live) return;
      if (!r.ok) return setError(r.error);
      setList(r.data.list);
      setEntries(r.data.entries);
    });
    return () => { live = false; };
  }, [slug, token]);

  async function vote(e: RankEntry, value: 1 | -1) {
    if (!token) return setNeedSignIn(true);
    if (busy) return;
    setBusy(e.id);
    // Show the thumb at once; the server's counts replace it, a failure puts the old ones back.
    const shown = thumbsAfter({ up: e.ups, down: e.downs, mine: e.mine }, value, true);
    setEntries((xs) => xs.map((x) => (x.id === e.id ? { ...x, ups: shown.up, downs: shown.down, mine: shown.mine } : x)));
    const r = await rankApi.vote(token, e.id, value);
    setBusy(null);
    if (!r.ok) {
      setEntries((xs) => xs.map((x) => (x.id === e.id ? { ...x, ups: e.ups, downs: e.downs, mine: e.mine } : x)));
      return setMsg(r.error);
    }
    setEntries((xs) => xs.map((x) => (x.id === e.id ? { ...x, ...r.data } : x)));
  }

  async function report(reason: string) {
    if (!token) return setNeedSignIn(true);
    const r = await rankApi.report(token, slug, reason);
    setReporting(false);
    setMsg(r.ok ? "Thanks. We'll take a look." : r.error);
  }

  if (error) return <PageShell width="md"><PageHeader title="List not found" subtitle={error} back={{ href: "/rankings", label: "Rankings" }} /></PageShell>;
  if (!list) return <PageShell width="md"><p className="text-sm text-muted-foreground">Loading…</p></PageShell>;
  if (list.mature && !showMature && !list.mine) return <PageShell width="md"><MatureGate onShow={() => setShowMature(true)} back={{ href: "/rankings", label: "Back to Rankings" }} /></PageShell>;

  return (
    <PageShell width="md" className="space-y-6">
      <PageHeader title={list.title} subtitle={list.description || undefined} icon={ListOrdered} topic={list.topicId ?? undefined} back={{ href: "/rankings", label: "Rankings" }}>
        <p className="text-sm text-muted-foreground">
          {list.kind === "player" ? `A list by ${list.author}` : "Kept by TopPic"} · {list.entries} entries · {list.votes} {list.votes === 1 ? "vote" : "votes"}
          {list.mine && <> · <Link className="underline" href={`/rankings/${slug}/edit`}>Edit</Link></>}
        </p>
      </PageHeader>

      {list.status !== "published" && <p className="surface p-4 text-sm text-amber-200">Only you can see this: it isn&apos;t published yet.</p>}

      {needSignIn && !user && (
        <div className="surface flex flex-wrap items-center gap-3 p-4 text-sm" role="status">
          <span className="mr-auto">Sign in to vote. It&apos;s free.</span>
          <Link href={`/login?next=${encodeURIComponent(path)}`} className="rounded-xl bg-primary px-4 py-2 font-semibold text-white">Sign in</Link>
          <Link href="/signup" className="rounded-xl border border-white/10 px-4 py-2 font-semibold">Create an account</Link>
        </div>
      )}

      <ol className="space-y-2">
        {entries.map((e, i) => (
          <li key={e.id} className="surface flex items-center gap-3 p-3">
            <span className="w-7 shrink-0 text-right font-mono text-sm text-muted-foreground">{i + 1}</span>
            <EntryPicture listKind={list.kind} entryKey={e.key} name={e.name} imageQuery={e.imageQuery} />
            <span className="min-w-0 flex-1 truncate font-semibold">{e.name}</span>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => vote(e, 1)} disabled={busy === e.id} aria-pressed={e.mine === 1} aria-label={`Thumbs up ${e.name}`}
                className={`inline-flex min-h-11 min-w-14 items-center justify-center gap-1 rounded-xl px-2 text-sm ${e.mine === 1 ? "bg-emerald-500/25 text-emerald-200" : "bg-white/5 text-muted-foreground"}`}>
                <ThumbsUp className="h-4 w-4" />{e.ups}
              </button>
              <button type="button" onClick={() => vote(e, -1)} disabled={busy === e.id} aria-pressed={e.mine === -1} aria-label={`Thumbs down ${e.name}`}
                className={`inline-flex min-h-11 min-w-14 items-center justify-center gap-1 rounded-xl px-2 text-sm ${e.mine === -1 ? "bg-accent/25 text-accent" : "bg-white/5 text-muted-foreground"}`}>
                <ThumbsDown className="h-4 w-4" />{e.downs}
              </button>
            </div>
          </li>
        ))}
      </ol>

      {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
      {list.kind === "player" && !list.mine && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" onClick={() => (token ? setReporting((x) => !x) : setNeedSignIn(true))} className="inline-flex items-center gap-1 text-muted-foreground underline"><Flag className="h-4 w-4" />Report this list</button>
          {reporting && REASONS.map(([id, label]) => <button key={id} type="button" onClick={() => report(id)} className="rounded-full border border-white/10 px-3 py-1">{label}</button>)}
        </div>
      )}
    </PageShell>
  );
}
