"use client";

// The draft editor's fast start: fill the pool from a Wikipedia list or with AI. A fill only changes the form; the
// author trims it and publishes as usual. The last fill can be undone.
import { useState } from "react";
import { Panel, controlCls } from "../components/ui";
import { Field } from "../play/setupParts";
import { customApi } from "../lib/communityApi";
import type { EditorFields } from "./lines";
import { applyFill, bestTable, draftFromTable, fetchWikiTables, nameColumn, numberColumns, SKIP_STAT, type WikiTable } from "./wikiImport";

const btn = "min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50";
const MAX_STATS = 6;

export function FillDraft({ f, setF, token }: { f: EditorFields; setF: (f: EditorFields) => void; token: string | null }) {
  const [mode, setMode] = useState<"wiki" | "ai">("wiki");
  const [undo, setUndo] = useState<EditorFields | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const fill = (out: { stats: string; body: string }, text: string) => {
    setUndo(f);
    setF(applyFill(f, out));
    setMsg({ tone: "ok", text });
  };

  return (
    <Panel title="Fill it fast" hint="Start from a Wikipedia list or let the AI write one. You can change anything after.">
      <div className="space-y-3">
        <div role="tablist" aria-label="Fill from" className="inline-flex rounded-full border border-white/10 p-0.5 text-sm">
          {(["wiki", "ai"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setMsg(null); }}
              className={`min-h-9 rounded-full px-4 ${mode === m ? "bg-white/10 font-semibold" : "text-muted-foreground"}`}>{m === "wiki" ? "From Wikipedia" : "With AI"}</button>
          ))}
        </div>
        {mode === "wiki" ? <FromWiki onFill={fill} onError={(text) => setMsg({ tone: "bad", text })} /> : <WithAi f={f} token={token} onFill={fill} onError={(text) => setMsg({ tone: "bad", text })} />}
        {msg && (
          <p className={`text-sm ${msg.tone === "ok" ? "text-emerald-300" : "text-accent"}`} role="status">
            {msg.text}
            {msg.tone === "ok" && undo && <> <button type="button" className="font-semibold underline" onClick={() => { setF(undo); setUndo(null); setMsg(null); }}>Undo</button></>}
          </p>
        )}
      </div>
    </Panel>
  );
}

function FromWiki({ onFill, onError }: { onFill: (o: { stats: string; body: string }, text: string) => void; onError: (t: string) => void }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [tables, setTables] = useState<WikiTable[] | null>(null);
  const [at, setAt] = useState(0);
  const [name, setName] = useState(0);
  const [group, setGroup] = useState(-1);
  const [stats, setStats] = useState<number[]>([]);
  const t = tables?.[at];

  const pick = (list: WikiTable[], i: number) => {
    const tb = list[i]!;
    setAt(i);
    setName(Math.max(0, nameColumn(tb)));
    setGroup(-1);
    setStats(numberColumns(tb).filter((c) => c !== nameColumn(tb) && !SKIP_STAT.test(tb.headers[c] ?? "")).slice(0, 3));
  };
  async function find(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetchWikiTables(link);
    setBusy(false);
    if (!r.ok) { setTables(null); return onError(r.error); }
    setTables(r.tables);
    pick(r.tables, bestTable(r.tables));
  }
  function go() {
    if (!t) return;
    if (stats.length < 2) return onError("Pick at least 2 number columns for stats.");
    const d = draftFromTable(t, { name, stats, ...(group >= 0 ? { group } : {}) });
    const n = d.body ? d.body.split("\n").length : 0;
    if (!n) return onError("No rows had a name and every chosen number. Try other columns.");
    onFill(d, `Filled ${n} picks from Wikipedia${d.dropped ? ` (${d.dropped} rows left out: missing numbers, repeats or over the limit)` : ""}. Stats run 0 to 100 by rank in the list.`);
  }

  return (
    <div className="space-y-3">
      <form onSubmit={find} className="flex flex-wrap gap-2">
        <input className={`${controlCls} min-w-0 flex-1`} value={link} onChange={(e) => setLink(e.target.value)} placeholder="en.wikipedia.org/wiki/List_of_tallest_buildings" aria-label="Wikipedia link" />
        <button type="submit" className={`${btn} bg-white/10`} disabled={busy || !link.trim()}>{busy ? "Reading…" : "Find tables"}</button>
      </form>
      {tables && t && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Table">
            <select className={controlCls} value={at} onChange={(e) => pick(tables, Number(e.target.value))}>
              {tables.map((tb, i) => <option key={i} value={i}>{`${i + 1}. ${tb.caption || "Table"} (${tb.rows.length} rows)`.slice(0, 90)}</option>)}
            </select>
          </Field>
          <Field label="Names from">
            <select className={controlCls} value={name} onChange={(e) => setName(Number(e.target.value))}>
              {t.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select>
          </Field>
          <Field label="Group from" hint="Optional: a team, a country, a decade.">
            <select className={controlCls} value={group} onChange={(e) => setGroup(Number(e.target.value))}>
              <option value={-1}>No group</option>
              {t.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select>
          </Field>
          <Field label="Stats" hint={`2 to ${MAX_STATS} number columns. Higher number, higher stat.`}>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Stat columns">
              {numberColumns(t).filter((c) => c !== name).map((c) => {
                const on = stats.includes(c);
                return (
                  <label key={c} className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${on ? "border-secondary bg-secondary/15" : "border-white/10"}`}>
                    <input type="checkbox" checked={on} disabled={!on && stats.length >= MAX_STATS} onChange={() => setStats(on ? stats.filter((x) => x !== c) : [...stats, c])} />
                    {t.headers[c] || `Column ${c + 1}`}
                  </label>
                );
              })}
            </div>
          </Field>
          <div className="sm:col-span-2"><button type="button" onClick={go} className={`${btn} bg-primary text-white`}>Fill the pool</button></div>
        </div>
      )}
    </div>
  );
}

function WithAi({ f, token, onFill, onError }: { f: EditorFields; token: string | null; onFill: (o: { stats: string; body: string }, text: string) => void; onError: (t: string) => void }) {
  const [theme, setTheme] = useState(f.title);
  const [count, setCount] = useState(24);
  const [busy, setBusy] = useState(false);
  const stats = (f.stats ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!token) return <p className="text-sm text-muted-foreground">Sign in to fill with AI.</p>;
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (stats.length === 1 || stats.length > MAX_STATS) return onError(`Name 2 to ${MAX_STATS} stats above, or clear them and the AI will choose.`);
    setBusy(true);
    const r = await customApi.fill(token!, { theme, count, stats });
    setBusy(false);
    if (!r.ok) return onError(r.error);
    onFill(r.data, `Filled ${r.data.body.split("\n").length} picks with AI. Check the names and scores: they're the AI's opinion, not data.`);
  }
  return (
    <form onSubmit={go} className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <Field label="What's it about?" hint={stats.length ? `Scored on your stats: ${stats.join(", ")}.` : "No stats yet: the AI picks 3 or 4."}>
        <input className={controlCls} value={theme} onChange={(e) => setTheme(e.target.value)} maxLength={120} placeholder="90s sitcoms" />
      </Field>
      <Field label="How many">
        <input type="number" className={`${controlCls} w-24`} min={8} max={60} value={count} onChange={(e) => setCount(Math.max(8, Math.min(60, Number(e.target.value) || 8)))} />
      </Field>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        <button type="submit" className={`${btn} bg-primary text-white`} disabled={busy || !theme.trim()}>{busy ? "Writing…" : "Fill with AI"}</button>
        <span className="text-xs text-muted-foreground">Uses one AI prompt from today&apos;s allowance.</span>
      </div>
    </form>
  );
}
