"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MatureTick } from "../community/mature";
import { ArrowDown, ArrowUp, ListOrdered, Plus, X } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../components/ui";
import { Field } from "../play/setupParts";
import { SignInGate } from "../components/SignInGate";
import { useAuth } from "../hooks/useAuth";
import { rankApi, type FoundEntity } from "../lib/communityApi";
import { CATEGORIES } from "../play/categories";
import { getCatalog } from "../topicDraft/catalogs";
import { LIST_LIMITS, checkRankList } from "../topicDraft/rankings";
import { EntryPicture } from "./parts";

/** An entry in the builder: picked from a topic (with its picture) or typed. */
type Draft = { name: string; topicId?: string; entitySlug?: string; imageQuery?: string | null };
const TOPICS = CATEGORIES.filter((c) => !c.hidden && getCatalog(c.id).length > 0 && c.id !== "fictional" && c.id !== "heroes-villains");

/** Make or edit a ranked list. Checked as you go with the same rules the server uses. */
export function Builder({ slug }: { slug?: string }) {
  const router = useRouter();
  const { user, token } = useAuth();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [entries, setEntries] = useState<Draft[]>([]);
  const [id, setId] = useState<string | undefined>();
  const [status, setStatus] = useState("draft");
  const [loading, setLoading] = useState(!!slug);
  const [typed, setTyped] = useState("");
  const [topic, setTopic] = useState(TOPICS[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [mature, setMature] = useState(false);

  useEffect(() => {
    if (!slug || !token) return;
    let live = true;
    rankApi.open(slug, token).then((r) => {
      if (!live) return;
      setLoading(false);
      if (!r.ok || !r.data.list.mine) return setNote({ tone: "bad", text: r.ok ? "You can only edit your own lists." : r.error });
      setTitle(r.data.list.title);
      setDescription(r.data.list.description);
      setEntries([...r.data.entries].sort((a, b) => a.sortOrder - b.sortOrder).map((e) => (e.topicId ? { name: e.name, topicId: e.topicId, entitySlug: e.entitySlug ?? undefined, imageQuery: e.imageQuery } : { name: e.name })));
      setId(r.data.list.id);
      setStatus(r.data.list.status);
      setMature(!!r.data.list.mature && r.data.list.matureSource === "author");
    });
    return () => { live = false; };
  }, [slug, token]);

  // Search the chosen topic as you type (in the browser: the topics ship with the site).
  const found = useMemo((): FoundEntity[] => {
    const needle = q.trim().toLowerCase();
    return getCatalog(topic).filter((i) => !needle || i.name.toLowerCase().includes(needle)).slice(0, 12).map((i) => ({ topicId: topic, entitySlug: i.id, name: i.name, imageQuery: i.q ?? null }));
  }, [topic, q]);

  const checked = useMemo(() => checkRankList({ title, description, entries }), [title, description, entries]);
  const full = entries.length >= LIST_LIMITS.entries[1];
  const has = (name: string) => entries.some((e) => e.name.toLowerCase() === name.toLowerCase());

  if (!user) return <Shell><SignInGate what="make ranked lists" /></Shell>;
  if (loading) return <Shell><p className="text-sm text-muted-foreground">Loading…</p></Shell>;

  const add = (d: Draft) => { if (!full && !has(d.name)) setEntries((xs) => [...xs, d]); };
  const move = (i: number, by: number) => setEntries((xs) => { const ys = [...xs]; const [x] = ys.splice(i, 1); ys.splice(i + by, 0, x!); return ys; });

  async function save(publish: boolean) {
    if (!token || busy) return;
    setBusy(true);
    setNote(null);
    const r = await rankApi.save(token, { title, description, entries, mature }, id);
    if (!r.ok) { setBusy(false); return setNote({ tone: "bad", text: r.error }); }
    setId(r.data.list.id);
    setStatus(r.data.list.status);
    if (!slug) router.replace(`/rankings/${r.data.list.slug}/edit`);
    if (!publish) { setBusy(false); return setNote({ tone: "ok", text: r.data.errors?.length ? "Saved. Fix the problems below before you publish." : "Saved." }); }
    const p = await rankApi.publish(token, r.data.list.id);
    setBusy(false);
    if (!p.ok) return setNote({ tone: "bad", text: p.errors?.length ? `${p.error} ${p.errors[0]}` : p.error });
    router.push(`/rankings/${r.data.list.slug}`);
  }

  return (
    <Shell>
      <Panel title="About it">
        <div className="grid gap-4">
          <Field label="Title"><input className={controlCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIST_LIMITS.title[1]} placeholder="Best Marvel villains" /></Field>
          <Field label="Description" hint="Optional."><input className={controlCls} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={LIST_LIMITS.description} placeholder="Who's the most fun to watch?" /></Field>
        </div>
      </Panel>

      <Panel title="Add from a topic" hint="Comes with its picture.">
        <div className="grid gap-3 sm:grid-cols-2">
          <select className={controlCls} value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic">
            {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input className={controlCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search the topic" />
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {found.map((f) => (
            <li key={f.entitySlug}>
              <button type="button" disabled={full || has(f.name)} onClick={() => add(f)} className="flex w-full items-center gap-2 rounded-xl bg-white/5 p-2 text-left text-sm disabled:opacity-40">
                <EntryPicture listKind="player" entryKey={f.entitySlug} name={f.name} imageQuery={f.imageQuery} size={32} />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <Plus className="h-4 w-4 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Or type one in">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { add({ name: typed.trim() }); setTyped(""); } }}>
          <input className={controlCls} value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={LIST_LIMITS.name} placeholder="Anything at all" aria-label="Type an entry" />
          <Button type="submit" variant="ghost" disabled={full || !typed.trim()}>Add</Button>
        </form>
      </Panel>

      <Panel title={`Your list (${entries.length})`} hint={`${LIST_LIMITS.entries[0]} to ${LIST_LIMITS.entries[1]} entries. This order shows until the votes come in.`}>
        {entries.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet. Add from a topic or type one in.</p> : (
          <ol className="space-y-2">
            {entries.map((e, i) => (
              <li key={`${e.topicId ?? "t"}:${e.entitySlug ?? e.name}`} className="flex items-center gap-2 rounded-xl bg-white/5 p-2">
                <span className="w-6 text-right font-mono text-xs text-muted-foreground">{i + 1}</span>
                <EntryPicture listKind="player" entryKey={e.entitySlug ?? e.name} name={e.name} imageQuery={e.imageQuery ?? null} size={32} />
                <span className="min-w-0 flex-1 truncate text-sm">{e.name}</span>
                <button type="button" aria-label={`Move ${e.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-11 w-9 place-items-center disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" aria-label={`Move ${e.name} down`} disabled={i === entries.length - 1} onClick={() => move(i, 1)} className="grid h-11 w-9 place-items-center disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                <button type="button" aria-label={`Remove ${e.name}`} onClick={() => setEntries((xs) => xs.filter((_, j) => j !== i))} className="grid h-11 w-9 place-items-center text-muted-foreground"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <div className="surface space-y-3 p-4" aria-live="polite">
        {checked.ok ? <p className="text-sm text-emerald-300">Ready to publish.</p> : <ul className="list-disc space-y-1 pl-5 text-sm text-amber-200">{checked.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <MatureTick on={mature} onChange={setMature} />
        {status === "hidden" && <p className="text-sm text-accent">An admin took this list down. You can still edit it, but it can&apos;t be published again.</p>}
        {note && <p className={`text-sm ${note.tone === "ok" ? "text-emerald-300" : "text-accent"}`}>{note.text}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => save(false)} disabled={busy}>Save draft</Button>
          <Button onClick={() => save(true)} disabled={busy || !checked.ok}>{status === "published" ? "Save and update" : "Publish"}</Button>
          <Link href="/creations" className="inline-flex min-h-11 items-center px-3 text-sm text-muted-foreground underline">My creations</Link>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <PageShell width="md" className="space-y-6">
      <PageHeader title="Make a ranked list" subtitle="Pick the entries; players vote them into order." icon={ListOrdered} back={{ href: "/rankings", label: "Rankings" }} />
      {children}
    </PageShell>
  );
}
