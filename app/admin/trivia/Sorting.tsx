"use client";

// Admin sorting for trivia: a level (Easy, Medium, Hard) on each board or survey, and labels the admins make up.
import { useState } from "react";

export type Label = { id: string; name: string };
export const LEVELS = [{ value: 1, name: "Easy" }, { value: 2, name: "Medium" }, { value: 3, name: "Hard" }] as const;

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const chip = (on: boolean) => `min-h-9 rounded-full border px-3 text-sm ${on ? "border-secondary bg-primary/40 font-semibold" : "border-white/10 bg-white/5 hover:bg-white/10"}`;

async function call(token: string, method: string, path: string, body?: object) {
  const res = await fetch(`${API_URL}/admin/trivia/${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

/** Make, rename and delete labels. Deleting takes the label off every question that has it. */
export function LabelManager({ token, labels, onChange }: { token: string; labels: Label[]; onChange: (labels: Label[]) => void }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    const r = await call(token, "POST", "labels", { name });
    if (!r.ok) return setError(r.data.error ?? "Couldn't make that label");
    setError(null);
    setName("");
    onChange([...labels, r.data.label].sort((a, b) => a.name.localeCompare(b.name)));
  };
  const rename = async () => {
    if (!editing) return;
    const r = await call(token, "PATCH", `labels/${editing.id}`, { name: editing.name });
    if (!r.ok) return setError(r.data.error ?? "Couldn't rename that label");
    setError(null);
    onChange(labels.map((l) => (l.id === editing.id ? { ...l, name: editing.name.replace(/\s+/g, " ").trim() } : l)));
    setEditing(null);
  };
  const remove = async (id: string) => {
    const r = await call(token, "DELETE", `labels/${id}`);
    if (!r.ok) return setError("Couldn't delete that label");
    setConfirm(null);
    onChange(labels.filter((l) => l.id !== id));
  };

  return (
    <details className="rounded-xl border border-white/10 bg-card/70 p-4">
      <summary className="cursor-pointer font-semibold">Labels ({labels.length})</summary>
      <p className="mt-2 text-sm text-muted-foreground">Make your own labels to sort questions, like &quot;Kids&quot;, &quot;Spicy&quot; or &quot;Sports nerds&quot;. Put them on boards and surveys below, then filter by them.</p>
      <ul className="mt-3 space-y-2">
        {labels.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-2 text-sm">
            {editing?.id === l.id ? (
              <>
                <input className="min-h-9 rounded-lg border border-white/10 bg-card px-3" value={editing.name} maxLength={30} autoFocus onChange={(e) => setEditing({ id: l.id, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && rename()} aria-label="Label name" />
                <button className="min-h-9 rounded-lg bg-primary px-3" onClick={rename}>Save</button>
                <button className="min-h-9 rounded-lg bg-white/10 px-3" onClick={() => setEditing(null)}>Cancel</button>
              </>
            ) : confirm === l.id ? (
              <>
                <span>Delete &quot;{l.name}&quot; and take it off every question?</span>
                <button className="min-h-9 rounded-lg bg-accent/80 px-3 font-semibold" onClick={() => remove(l.id)}>Delete</button>
                <button className="min-h-9 rounded-lg bg-white/10 px-3" onClick={() => setConfirm(null)}>Keep</button>
              </>
            ) : (
              <>
                <span className="font-semibold">{l.name}</span>
                <button className="min-h-9 rounded-lg bg-white/10 px-3" onClick={() => setEditing({ id: l.id, name: l.name })}>Rename</button>
                <button className="min-h-9 rounded-lg bg-white/10 px-3" onClick={() => setConfirm(l.id)}>Delete</button>
              </>
            )}
          </li>
        ))}
        {!labels.length && <li className="text-sm text-muted-foreground">No labels yet.</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <input className="min-h-10 rounded-lg border border-white/10 bg-card px-3 text-sm" value={name} maxLength={30} placeholder="New label" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && add()} aria-label="New label" />
        <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold disabled:opacity-50" disabled={!name.trim()} onClick={add}>Add label</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
    </details>
  );
}

/** One board's or survey's level and labels. Tap a level again to clear it. */
export function ItemSort({ token, kind, id, level, chosen, labels, onSaved }: { token: string; kind: "category" | "survey"; id: string; level: number | null; chosen: string[]; labels: Label[]; onSaved: (patch: { level?: number | null; labels?: string[] }) => void }) {
  const [error, setError] = useState(false);
  const save = async (patch: { level?: number | null; labels?: string[] }) => {
    const r = await call(token, "POST", "classify", { kind, id, ...patch });
    setError(!r.ok);
    if (r.ok) onSaved(patch);
  };
  const toggle = (lid: string) => save({ labels: chosen.includes(lid) ? chosen.filter((x) => x !== lid) : [...chosen, lid] });
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Sorting">
      <span className="text-sm text-muted-foreground">Level:</span>
      {LEVELS.map((l) => <button key={l.value} type="button" aria-pressed={level === l.value} className={chip(level === l.value)} onClick={() => save({ level: level === l.value ? null : l.value })}>{l.name}</button>)}
      {labels.length > 0 && <span className="ml-2 text-sm text-muted-foreground">Labels:</span>}
      {labels.map((l) => <button key={l.id} type="button" aria-pressed={chosen.includes(l.id)} className={chip(chosen.includes(l.id))} onClick={() => toggle(l.id)}>{l.name}</button>)}
      {error && <span role="alert" className="text-sm text-accent">Couldn&apos;t save.</span>}
    </div>
  );
}
