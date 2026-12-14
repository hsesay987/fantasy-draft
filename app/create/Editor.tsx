"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PenLine } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../components/ui";
import { Field } from "../play/setupParts";
import { SignInGate } from "../components/SignInGate";
import { useAuth } from "../hooks/useAuth";
import { customApi } from "../lib/communityApi";
import { LIMITS, checkCustom, customKind, customSummary, draftStats, type CustomKind } from "../topicDraft/custom";
import { CATALOG_META } from "../topicDraft/catalogs";
import { statLabel } from "../topicDraft/stats";

/** Built-in topics a player can write draft missions for. */
const DRAFT_TOPICS = CATALOG_META.filter((m) => m.kind === "character" && draftStats(m.id).length);
import { EXAMPLES, LINE_HELP, blankFields, fromContent, toInput, type EditorFields } from "./lines";
import { ROW_NOUN, columnsFor } from "./rows";
import { RowEditor, SectionEditor } from "./RowEditor";
import { MatureTick } from "../community/mature";
import { FillDraft } from "./FillDraft";

const area = `${controlCls} min-h-48 py-2 font-mono text-sm leading-6`;

/** Write or edit one custom game. Everything is checked as you type with the same rules the server uses. */
export function Editor({ kind, slug }: { kind: CustomKind; slug?: string }) {
  const meta = customKind(kind)!;
  const router = useRouter();
  const { user, token } = useAuth();
  const [f, setF] = useState<EditorFields>(() => blankFields(kind));
  const [id, setId] = useState<string | undefined>();
  const [status, setStatus] = useState<string>("draft");
  const [loading, setLoading] = useState(!!slug);
  const [busy, setBusy] = useState(false);
  // "form": labelled boxes per row; "text": the raw lines, for pasting a whole list at once.
  const [view, setView] = useState<"form" | "text">("form");
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string; errors?: string[] } | null>(null);
  // The author's own 18+ tick, and who else labelled it (the filter or an admin), which the tick can't undo.
  const [mature, setMature] = useState(false);
  const [labelledBy, setLabelledBy] = useState<string | null>(null);
  // In the game as a Community pick: saving a change takes it out until an admin adds it again.
  const [featured, setFeatured] = useState(false);

  useEffect(() => {
    if (!slug || !token) return;
    let live = true;
    customApi.open(slug, token).then((r) => {
      if (!live) return;
      setLoading(false);
      if (!r.ok || !r.data.game.mine) return setNote({ tone: "bad", text: r.ok ? "You can only edit your own games." : r.error });
      const g = r.data.game;
      setF(fromContent({ kind: g.kind, title: g.title, description: g.description, content: g.content as never }));
      setId(g.id);
      setStatus(g.status);
      setMature(!!g.mature && g.matureSource === "author");
      setLabelledBy(g.mature && g.matureSource !== "author" ? g.matureSource ?? "filter" : null);
      setFeatured(!!g.featured);
    });
    return () => { live = false; };
  }, [slug, token]);

  const input = useMemo(() => toInput(kind, f), [kind, f]);
  const checked = useMemo(() => checkCustom(input), [input]);
  const set = (k: keyof EditorFields) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const put = (k: keyof EditorFields) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const help = LINE_HELP[kind];
  const count = f.body.split("\n").filter((l) => l.trim()).length;

  if (!user) return <Shell kind={kind}><SignInGate what="make your own games" /></Shell>;
  if (loading) return <Shell kind={kind}><p className="text-sm text-muted-foreground">Loading…</p></Shell>;

  async function save(publish: boolean) {
    if (!token || busy) return;
    setBusy(true);
    setNote(null);
    const saved = await customApi.save(token, { ...input, mature }, id);
    if (!saved.ok) { setBusy(false); return setNote({ tone: "bad", text: saved.error, errors: saved.errors }); }
    const g = saved.data.game;
    setId(g.id);
    setStatus(g.status);
    setFeatured(!!g.featured);
    if (!g.mature) setLabelledBy(null);
    if (!slug) router.replace(`/create/${kind}/${g.slug}`);
    if (!publish) { setBusy(false); return setNote({ tone: "ok", text: g.errors?.length ? "Saved. Fix the problems below before you publish." : "Saved." }); }
    const pub = await customApi.publish(token, g.id);
    setBusy(false);
    if (!pub.ok) return setNote({ tone: "bad", text: pub.error, errors: pub.errors });
    router.push(`/community/${g.slug}`);
  }

  return (
    <Shell kind={kind}>
      <Panel title="About it">
        <div className="grid gap-4">
          <Field label="Title"><input className={controlCls} value={f.title} onChange={set("title")} maxLength={LIMITS.title} placeholder={EXAMPLES[kind].title} /></Field>
          <Field label="Description" hint="Optional. One line on what it's about."><input className={controlCls} value={f.description} onChange={set("description")} maxLength={LIMITS.description} placeholder={EXAMPLES[kind].description} /></Field>
          {kind === "draft" && (
            <>
              <Field label="What the things are called"><input className={controlCls} value={f.noun ?? ""} onChange={set("noun")} maxLength={LIMITS.noun} placeholder="Toppings" /></Field>
              <Field label="Stats" hint="2 to 6, split by commas. Every thing gets a score from 0 to 100 for each."><input className={controlCls} value={f.stats ?? ""} onChange={set("stats")} placeholder="Flavour, Crunch, Mess" /></Field>
            </>
          )}
          {kind === "criteria" && (
            <Field label="Topic" hint={view === "text" ? `Weights go in this order: ${draftStats(f.topic ?? "").map((k) => statLabel(k, f.topic)).join(", ")}.` : "Each mission says how much every stat of this topic counts."}>
              <select className={controlCls} value={f.topic ?? ""} onChange={set("topic")}>
                {DRAFT_TOPICS.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select>
            </Field>
          )}
          {kind === "vote" && <Field label="The question every card asks" hint="Optional."><input className={controlCls} value={f.ask ?? ""} onChange={set("ask")} maxLength={LIMITS.prompt} placeholder="Which side are you on?" /></Field>}
          <MatureTick on={mature} onChange={setMature} />
          {labelledBy && <p className="-mt-2 text-xs text-muted-foreground">{labelledBy === "admin" ? "An admin" : "Our filter"} labelled this 18+, so it stays mature whatever you tick.</p>}
          {featured && <p className="rounded-lg bg-primary/20 p-3 text-sm">This deck is in the game as a Community pick. Saving a change takes it out until an admin looks at it again.</p>}
        </div>
      </Panel>

      {kind === "draft" && <FillDraft f={f} setF={setF} token={token} />}

      <Panel title={help.label} hint={view === "text" ? help.hint : undefined}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="How to edit" className="inline-flex rounded-full border border-white/10 p-0.5 text-sm">
              {(["form", "text"] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                  className={`min-h-9 rounded-full px-4 ${view === v ? "bg-white/10 font-semibold" : "text-muted-foreground"}`}>{v === "form" ? "Form" : "Paste as text"}</button>
              ))}
            </div>
            {!f.body.trim() && <button type="button" className="text-sm font-semibold text-secondary underline" onClick={() => setF({ ...EXAMPLES[kind] })}>Start from an example</button>}
          </div>
          {view === "text" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <code className="rounded bg-white/5 px-2 py-1">{help.format}</code>
                <span>{count} {count === 1 ? "line" : "lines"}</span>
              </div>
              <textarea className={area} value={f.body} onChange={set("body")} spellCheck={false} aria-label={help.label} placeholder={EXAMPLES[kind].body.split("\n").slice(0, 4).join("\n")} />
            </>
          ) : kind === "summit" ? (
            <SectionEditor body={f.body} onChange={put("body")} max={LIMITS.categories[1]} />
          ) : kind === "draft" && !(f.stats ?? "").trim() ? (
            <p className="text-sm text-muted-foreground">Name your stats above first: each thing gets a score for every stat.</p>
          ) : (
            <RowEditor cols={columnsFor(kind, f)} body={f.body} onChange={put("body")} noun={ROW_NOUN[kind].one} many={ROW_NOUN[kind].many} max={ROW_NOUN[kind].max} />
          )}
        </div>
      </Panel>

      {kind === "draft" && (
        <Panel title="Ways to judge a draft" hint={view === "text" ? "1 to 6 lenses. Each says how much every stat counts, 0 to 3, in the order of your stats." : "1 to 6 lenses. Pick how much each stat counts, from 0 (not at all) to 3 (a lot)."}>
          {view === "text" || !(f.stats ?? "").trim() ? (
            <textarea className={`${area} min-h-24`} value={f.lenses ?? ""} onChange={set("lenses")} spellCheck={false} aria-label="Lenses" placeholder={"Date night | 3 | 0 | 2\nMovie night | 2 | 3 | 0"} />
          ) : (
            <RowEditor cols={columnsFor("lenses", f)} body={f.lenses ?? ""} onChange={put("lenses")} noun="lens" many="lenses" max={ROW_NOUN.lenses.max} />
          )}
        </Panel>
      )}

      <div className="surface space-y-3 p-4" aria-live="polite">
        {checked.ok ? <p className="text-sm text-emerald-300">Ready to publish: {customSummary(checked.data)}.</p> : (
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-200">{checked.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        )}
        {note && (
          <div className={`text-sm ${note.tone === "ok" ? "text-emerald-300" : "text-accent"}`}>
            {note.text}
            {note.errors?.length ? <ul className="mt-1 list-disc pl-5">{note.errors.map((e) => <li key={e}>{e}</li>)}</ul> : null}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => save(false)} disabled={busy}>Save draft</Button>
          <Button onClick={() => save(true)} disabled={busy || !checked.ok}>{status === "published" ? "Save and update" : "Publish"}</Button>
          <Link href="/creations" className="inline-flex min-h-11 items-center px-3 text-sm text-muted-foreground underline">My creations</Link>
        </div>
        {status === "hidden" && <p className="text-sm text-accent">An admin took this game down. You can still edit it, but it can&apos;t be published again.</p>}
        {meta.room && <p className="text-xs text-muted-foreground">This game is played in a room: once it&apos;s published, its page has a button that opens a room with your deck.</p>}
      </div>
    </Shell>
  );
}

function Shell({ kind, children }: { kind: CustomKind; children: React.ReactNode }) {
  const meta = customKind(kind)!;
  return (
    <PageShell width="md" className="space-y-6">
      <PageHeader title={`New ${meta.title.replace(/^[A-Z][a-z]/, (w) => w.toLowerCase())}`} subtitle={meta.blurb} icon={PenLine} back={{ href: "/community", label: "Community" }} />
      {children}
    </PageShell>
  );
}
