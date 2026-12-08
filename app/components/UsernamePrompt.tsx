"use client";
// Every signed-in account needs a username. Anyone without one picks it here before going on (or signs out).
import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { saveUsername, UsernameField, useUsernameCheck } from "./UsernameField";

export default function UsernamePrompt() {
  const { user, token, setAuth } = useAuth();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const state = useUsernameCheck(value, token);
  if (!user || !token || user.username) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !user) return;
    setSaving(true);
    const r = await saveUsername(token, value);
    setSaving(false);
    if (r.ok === false) return setError(r.error);
    setAuth(token, { ...user, username: r.username });
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="pick-username">
      <form onSubmit={save} className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-card p-6 text-foreground shadow-2xl">
        <div className="space-y-1">
          <h2 id="pick-username" className="text-xl font-bold text-secondary">Pick your username</h2>
          <p className="text-sm text-muted-foreground">Every player now has a unique username. It&apos;s what other players see in rooms, rankings and community games. You can change it once every 30 days.</p>
        </div>
        <UsernameField value={value} onChange={(v) => { setValue(v); setError(null); }} state={state} autoFocus />
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setAuth(null, null)} className="text-sm text-muted-foreground underline">Sign out</button>
          <button type="submit" disabled={state.status !== "free" || saving} className="min-h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
