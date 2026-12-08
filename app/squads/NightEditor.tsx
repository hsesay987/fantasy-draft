"use client";

// Plan or change a game night: when, how often, a note, and optionally a deck the host prepared for the group.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Chip, controlCls } from "../components/ui";
import { customApi, type GameCard } from "../lib/communityApi";
import { gameName } from "../lib/gameName";
import type { Night, NightForm } from "../lib/groupsApi";
import { DECK_FORMATS, NOTE_MAX, REPEATS, REPEAT_LABEL, TITLE_MAX, type Repeat } from "../topicDraft/gameNights";

const localZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function NightEditor({ token, night, onSave, onClose }: { token: string; night?: Night; onSave: (n: NightForm) => Promise<string | null>; onClose: () => void }) {
  const [f, setF] = useState<NightForm>(() => night
    ? { title: night.title, date: night.date, time: night.time, timeZone: night.timeZone, repeat: night.repeat, note: night.note, deckSlug: night.deck?.slug ?? null, format: night.deck?.format ?? null }
    : { title: "Game night", date: today(), time: "20:00", timeZone: localZone(), repeat: "weekly", note: "", deckSlug: null, format: null });
  const [decks, setDecks] = useState<GameCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<NightForm>) => setF((x) => ({ ...x, ...patch }));

  useEffect(() => {
    let live = true;
    customApi.mine(token).then((r) => live && setDecks(r.ok ? r.data.games.filter((g) => DECK_FORMATS[g.kind] && (g.status === "draft" || g.status === "published")) : []));
    return () => { live = false; };
  }, [token]);

  const chosen = decks?.find((d) => d.slug === f.deckSlug);
  const formats = chosen ? DECK_FORMATS[chosen.kind] ?? [] : [];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const err = await onSave(f);
    setBusy(false);
    setError(err);
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">Name</span>
        <input className={controlCls} value={f.title} maxLength={TITLE_MAX} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="text-muted-foreground">{f.repeat === "none" ? "Date" : "First night"}</span>
          <input type="date" className={controlCls} value={f.date} onChange={(e) => set({ date: e.target.value })} required />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted-foreground">Starts at</span>
          <input type="time" className={controlCls} value={f.time} onChange={(e) => set({ time: e.target.value })} required />
        </label>
      </div>
      <p className="text-sm text-muted-foreground">Time zone: {f.timeZone.replace(/_/g, " ")}. Everyone sees the night in their own time.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="How often">
        {REPEATS.map((r: Repeat) => <Chip key={r} selected={f.repeat === r} onClick={() => set({ repeat: r })}>{REPEAT_LABEL[r]}</Chip>)}
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">Note (optional)</span>
        <textarea className={`${controlCls} min-h-20 py-2`} value={f.note} maxLength={NOTE_MAX} onChange={(e) => set({ note: e.target.value })} placeholder="Bring snacks. We start with Imposter." />
      </label>
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">A game you prepared (optional). Your own decks play here even before you publish them.</p>
        {decks == null ? <p className="text-muted-foreground">Loading your decks…</p> : decks.length === 0 ? (
          <p className="text-muted-foreground">You have no party decks yet. <Link href="/creations" className="text-secondary underline">Make one</Link> and it shows up here.</p>
        ) : (
          <select className={controlCls} value={f.deckSlug ?? ""} aria-label="Prepared deck"
            onChange={(e) => { const d = decks.find((x) => x.slug === e.target.value); set({ deckSlug: d?.slug ?? null, format: d ? DECK_FORMATS[d.kind]?.[0] ?? null : null }); }}>
            <option value="">No deck, we&apos;ll pick in the room</option>
            {decks.map((d) => <option key={d.slug} value={d.slug}>{d.title}{d.status === "draft" ? " (not published)" : ""}</option>)}
          </select>
        )}
        {formats.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Play it as">
            {formats.map((x) => <Chip key={x} selected={f.format === x} onClick={() => set({ format: x })}>{gameName(x)}</Chip>)}
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="min-h-11 rounded-xl px-5 font-semibold disabled:opacity-50">{busy ? "Saving…" : night ? "Save changes" : "Plan it"}</Button>
        <Button type="button" variant="ghost" onClick={onClose} className="min-h-11 rounded-xl px-5">Cancel</Button>
      </div>
    </form>
  );
}
