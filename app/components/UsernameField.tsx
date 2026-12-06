"use client";
// A username box that says, as you type, whether the name is free (the rules are checked here and on the server).
import { useEffect, useState } from "react";
import { API_URL } from "../play/onlineApi";
import { checkUsername, USERNAME_RULES } from "../topicDraft/username";

export type NameState = { status: "empty" | "checking" | "free" | "bad"; reason?: string };

/** `token` lets your own current name count as free. */
export function useUsernameCheck(value: string, token?: string | null, current?: string | null): NameState {
  const [state, setState] = useState<NameState>({ status: "empty" });
  useEffect(() => {
    const v = value.trim();
    let live = true;
    const t = setTimeout(async () => {
      if (!v) return setState({ status: "empty" });
      const local = checkUsername(v);
      if (local.ok === false) return setState({ status: "bad", reason: local.error });
      if (current && current === v) return setState({ status: "free" });
      setState({ status: "checking" });
      try {
        const res = await fetch(`${API_URL}/auth/username?${new URLSearchParams({ u: v })}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const d = await res.json();
        if (live) setState(d.free ? { status: "free" } : { status: "bad", reason: d.reason || "That name is taken." });
      } catch {
        if (live) setState({ status: "empty" });
      }
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [value, token, current]);
  return state;
}

export function UsernameField({ value, onChange, state, id = "username", autoFocus }: { value: string; onChange: (v: string) => void; state: NameState; id?: string; autoFocus?: boolean }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">Username</label>
      <input
        id={id}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        placeholder="e.g. Quiz_Wizard"
        aria-describedby={`${id}-help`}
        aria-invalid={state.status === "bad"}
        className="w-full rounded-lg border border-white/10 bg-background px-3 py-2 text-sm"
      />
      <p id={`${id}-help`} aria-live="polite" className={`text-xs ${state.status === "bad" ? "text-accent" : state.status === "free" ? "text-emerald-300" : "text-muted-foreground"}`}>
        {state.status === "bad" ? state.reason : state.status === "free" ? "That name is free." : state.status === "checking" ? "Checking…" : `${USERNAME_RULES} Other players see it.`}
      </p>
    </div>
  );
}

/** Save the signed-in player's username. */
export async function saveUsername(token: string, username: string): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${API_URL}/auth/username`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ username }) });
    const d = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, username: d.username } : { ok: false, error: d.error || "Couldn't save that name. Try again." };
  } catch {
    return { ok: false, error: "Can't reach the server. Check your connection." };
  }
}
