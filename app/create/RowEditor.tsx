"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { controlCls } from "../components/ui";
import { CLUES, columnsFor, fromRows, fromSections, toRows, toSections, type Col, type Section } from "./rows";

const blank = (cols: Col[]) => cols.map(() => "");
const small = `${controlCls} min-h-11 text-sm`;

/** Rows of labelled boxes over the same "a | b | c" lines the text editor writes. `body` stays the one source of truth. */
export function RowEditor({ cols, body, onChange, noun, many, max }: { cols: Col[]; body: string; onChange: (body: string) => void; noun: string; many: string; max?: number }) {
  const [rows, setRows] = useState<string[][]>(() => withBlank(toRows(body, cols), cols));
  const sent = useRef(body);
  const shape = cols.map((c) => c.label).join("|");

  // A change from outside (an example loaded, the text view, a new stat) re-reads the lines.
  useEffect(() => {
    if (body === sent.current && rows[0]?.length === cols.length) return;
    sent.current = body;
    setRows(withBlank(toRows(body, cols), cols));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, shape]);

  const update = (next: string[][]) => {
    setRows(next);
    const out = fromRows(next, cols);
    sent.current = out;
    onChange(out);
  };
  const setCell = (r: number, c: number, v: string) => update(rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  const filled = rows.filter((r) => r.some((c) => c.trim())).length;

  return (
    <div className="space-y-3">
      {rows.map((row, r) => (
        <RowCard key={r} n={r + 1} cols={cols} row={row} noun={noun} onCell={(c, v) => setCell(r, c, v)}
          onRemove={rows.length > 1 ? () => update(rows.filter((_, i) => i !== r)) : undefined} />
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={max != null && rows.length >= max} onClick={() => update([...rows, blank(cols)])}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-white/15 px-4 text-sm font-semibold disabled:opacity-40">
          <Plus className="h-4 w-4" />Add a {noun}
        </button>
        <span className="text-xs text-muted-foreground">{filled} {filled === 1 ? noun : many}{max ? ` · up to ${max}` : ""}</span>
      </div>
    </div>
  );
}

function withBlank(rows: string[][], cols: Col[]) {
  return rows.length ? rows : [blank(cols)];
}

function RowCard({ n, cols, row, noun, onCell, onRemove }: { n: number; cols: Col[]; row: string[]; noun: string; onCell: (c: number, v: string) => void; onRemove?: () => void }) {
  const texts = cols.map((c, i) => ({ c, i })).filter(({ c }) => c.type === "text");
  const rest = cols.map((c, i) => ({ c, i })).filter(({ c }) => c.type !== "text");
  return (
    <div className="space-y-2 rounded-xl border border-white/10 p-3">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{noun} {n}</span>
        {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${noun} ${n}`} className="-mr-2 grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-white/5"><X className="h-4 w-4" /></button>}
      </div>
      <div className={`grid grid-cols-[minmax(0,1fr)] gap-2 ${texts.length > 2 ? "sm:grid-cols-2" : ""}`}>
        {texts.map(({ c, i }, k) => (
          <input key={i} className={`${small} min-w-0 ${k === 0 && texts.length > 2 ? "sm:col-span-2" : ""}`} value={row[i] ?? ""} onChange={(e) => onCell(i, e.target.value)}
            aria-label={`${c.label} ${n}`} placeholder={c.optional ? `${c.label} (optional)` : n === 1 && c.placeholder ? `${c.label}, e.g. ${c.placeholder}` : c.label} />
        ))}
      </div>
      {rest.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1 pt-1 sm:grid-cols-2">
          {rest.map(({ c, i }) => (
            <div key={i} className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="min-w-20 flex-1 text-sm">{c.label}</span>
              {c.type === "number" ? (
                <div className="w-24 shrink-0"><input className={`${small} text-right`} type="number" inputMode="numeric" min={0} max={100} value={row[i] ?? ""} onChange={(e) => onCell(i, e.target.value)} aria-label={`${c.label} ${n}`} placeholder="0-100" /></div>
              ) : (
                <Segments value={row[i] ?? ""} options={c.type === "par" ? ["2", "3", "4"] : ["0", "1", "2", "3"]} empty={c.type === "par" ? "3" : "0"}
                  label={`${c.label} ${n}`} onPick={(v) => onCell(i, v)} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** A row of small buttons for a 0-3 weight or a 2/3/4 par. An empty cell shows as its default. */
function Segments({ value, options, empty, label, onPick }: { value: string; options: string[]; empty: string; label: string; onPick: (v: string) => void }) {
  const current = value === "" ? empty : String(Number(value));
  return (
    <div role="radiogroup" aria-label={label} className="flex w-32 shrink-0 overflow-hidden rounded-lg border border-white/10">
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={current === o} onClick={() => onPick(o)}
          className={`min-h-9 flex-1 text-sm tabular-nums transition-colors ${current === o ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-white/5"}`}>
          {o}
        </button>
      ))}
    </div>
  );
}

/** A Summit board: one card per category, each with its four clues, easiest first. */
export function SectionEditor({ body, onChange, max }: { body: string; onChange: (body: string) => void; max: number }) {
  const cols = columnsFor("summit", { title: "", description: "", body: "" });
  const fresh = (): Section => ({ name: "", rows: Array.from({ length: CLUES }, () => blank(cols)) });
  const read = (b: string) => { const s = toSections(b).map((x) => ({ ...x, rows: [...x.rows, ...Array.from({ length: Math.max(0, CLUES - x.rows.length) }, () => blank(cols))] })); return s.length ? s : [fresh()]; };
  const [sections, setSections] = useState<Section[]>(() => read(body));
  const sent = useRef(body);

  useEffect(() => {
    if (body === sent.current) return;
    sent.current = body;
    setSections(read(body));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body]);

  const update = (next: Section[]) => {
    setSections(next);
    const out = fromSections(next);
    sent.current = out;
    onChange(out);
  };

  return (
    <div className="space-y-4">
      {sections.map((s, k) => (
        <div key={k} className="surface space-y-3 p-3">
          <div className="flex items-center gap-2">
            <input className={`${small} min-w-0 flex-1 font-semibold`} value={s.name} placeholder={k === 0 ? "Category, e.g. Space" : `Category ${k + 1}`} aria-label={`Category ${k + 1}`}
              onChange={(e) => update(sections.map((x, i) => (i === k ? { ...x, name: e.target.value } : x)))} />
            {sections.length > 1 && <button type="button" aria-label={`Remove category ${k + 1}`} onClick={() => update(sections.filter((_, i) => i !== k))} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-white/5"><X className="h-4 w-4" /></button>}
          </div>
          {s.rows.slice(0, CLUES).map((row, r) => (
            <div key={r} className="space-y-2 border-t border-white/5 pt-2">
              <span className="text-xs text-muted-foreground">Clue {r + 1} · {["easiest", "harder", "harder still", "hardest"][r]}</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {cols.map((c, j) => (
                  <input key={j} className={`${small} min-w-0 ${j === 0 ? "sm:col-span-2" : ""}`} value={row[j] ?? ""} aria-label={`${c.label}, category ${k + 1}, clue ${r + 1}`}
                    placeholder={c.label}
                    onChange={(e) => update(sections.map((x, i) => (i === k ? { ...x, rows: x.rows.map((rr, ri) => (ri === r ? rr.map((v, vj) => (vj === j ? e.target.value : v)) : rr)) } : x)))} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
      <button type="button" disabled={sections.length >= max} onClick={() => update([...sections, fresh()])}
        className="inline-flex min-h-11 items-center gap-1 rounded-full border border-white/15 px-4 text-sm font-semibold disabled:opacity-40">
        <Plus className="h-4 w-4" />Add category
      </button>
    </div>
  );
}
