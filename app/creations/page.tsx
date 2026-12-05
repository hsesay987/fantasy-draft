"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FolderHeart, Plus } from "lucide-react";
import { PageHeader, PageShell, Section } from "../components/ui";
import { SignInGate } from "../components/SignInGate";
import { useAuth } from "../hooks/useAuth";
import { customApi, rankApi, type GameCard, type ListCard } from "../lib/communityApi";
import { CUSTOM_KINDS, customKind } from "../topicDraft/custom";

type Row = { key: string; id: string; title: string; what: string; detail: string; status: string; open: string; edit: string; kind: "game" | "list" };

const STATUS: Record<string, string> = { published: "Published", draft: "Draft", hidden: "Taken down" };
const chip = (s: string) => `rounded-full px-2 py-0.5 text-xs font-semibold ${s === "published" ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-muted-foreground"}`;

/** A player's games and lists as rows, newest edits first within each. */
async function loadRows(token: string): Promise<{ rows: Row[] } | { error: string }> {
  const [g, l] = await Promise.all([customApi.mine(token), rankApi.mine(token)]);
  if (!g.ok) return { error: g.error };
  if (!l.ok) return { error: l.error };
  const games = g.data.games.map((x: GameCard): Row => ({
    key: `g${x.id}`, id: x.id!, title: x.title, what: customKind(x.kind)?.title ?? x.kind, kind: "game", status: x.status,
    detail: `${x.summary} · ${x.plays} plays · ${x.likes} likes`, open: `/community/${x.slug}`, edit: `/create/${x.kind}/${x.slug}`,
  }));
  const lists = l.data.lists.map((x: ListCard): Row => ({
    key: `l${x.id}`, id: x.id, title: x.title, what: "Ranked list", kind: "list", status: x.status,
    detail: `${x.entries} entries · ${x.votes} votes`, open: `/rankings/${x.slug}`, edit: `/rankings/${x.slug}/edit`,
  }));
  return { rows: [...games, ...lists] };
}

/** Everything a signed-in player has made: their custom games and their ranked lists, with what they can do to each. */
export default function CreationsPage() {
  const { user, token } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!token) return;
    let live = true;
    loadRows(token).then((r) => {
      if (!live) return;
      if ("error" in r) setError(r.error);
      else setRows(r.rows);
    });
    return () => { live = false; };
  }, [token, version]);

  async function act(r: Row, what: "publish" | "unpublish" | "remove") {
    if (!token) return;
    setBusy(r.key);
    setError(null);
    const api = r.kind === "game" ? customApi : rankApi;
    const res = await api[what](token, r.id);
    setBusy(null);
    setConfirm(null);
    if (!res.ok) return setError(res.errors?.length ? `${res.error} ${res.errors[0]}` : res.error);
    setVersion((v) => v + 1);
  }

  return (
    <PageShell width="lg" className="space-y-8">
      <PageHeader title="My creations" subtitle="Games and lists you made. Publish them when they're ready; anyone can play and vote on published ones." icon={FolderHeart} back={{ href: "/community", label: "Community" }} />
      {!user ? <SignInGate what="see and manage what you make" /> : (
        <>
          <Section title="Make something">
            <div className="flex flex-wrap gap-2">
              {CUSTOM_KINDS.map((k) => (
                <Link key={k.kind} href={`/create/${k.kind}`} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-semibold"><Plus className="h-4 w-4" />{k.title}</Link>
              ))}
              <Link href="/rankings/new" className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-semibold"><Plus className="h-4 w-4" />Ranked list</Link>
            </div>
          </Section>
          <Section title="Yours">
            {error && <p className="mb-3 text-sm text-accent" role="alert">{error}</p>}
            {rows === null ? <p className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? (
              <p className="surface p-5 text-sm text-muted-foreground">Nothing yet. Pick something to make above.</p>
            ) : (
              <ul className="space-y-3">
                {rows.map((r) => (
                  <li key={r.key} className="surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={r.open} className="truncate font-semibold hover:underline">{r.title}</Link>
                        <span className={chip(r.status)}>{STATUS[r.status] ?? r.status}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{r.what} · {r.detail}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-sm">
                      <Link href={r.edit} className="rounded-lg border border-white/10 px-3 py-2">Edit</Link>
                      {r.status === "published"
                        ? <button type="button" disabled={busy === r.key} onClick={() => act(r, "unpublish")} className="rounded-lg border border-white/10 px-3 py-2">Unpublish</button>
                        : <button type="button" disabled={busy === r.key} onClick={() => act(r, "publish")} className="rounded-lg bg-primary px-3 py-2 font-semibold text-white">Publish</button>}
                      {confirm === r.key ? (
                        <>
                          <button type="button" disabled={busy === r.key} onClick={() => act(r, "remove")} className="rounded-lg bg-accent px-3 py-2 font-semibold text-black">Delete for good</button>
                          <button type="button" onClick={() => setConfirm(null)} className="rounded-lg px-3 py-2 text-muted-foreground">Keep it</button>
                        </>
                      ) : <button type="button" onClick={() => setConfirm(r.key)} className="rounded-lg px-3 py-2 text-muted-foreground">Delete</button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </PageShell>
  );
}
