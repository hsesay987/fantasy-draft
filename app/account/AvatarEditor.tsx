"use client";

import { useState } from "react";
import { UserAvatar } from "../components/UserAvatar";
import { TopicIcon } from "../components/icons/TopicIcon";
import { AVATAR_COLORS, AVATAR_GLYPHS, cleanAvatar, type Avatar } from "../topicDraft/avatar";
import { useAuth } from "../hooks/useAuth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const DEFAULT: Avatar = { glyph: "mystery", bg: "#6366f1", fg: "#f5f5f4" };

/** Pick a glyph and two colours for the account icon; saved with the profile. */
export function AvatarEditor() {
  const { user, token, setAuth } = useAuth();
  const [a, setA] = useState<Avatar>((cleanAvatar(user?.avatar) as Avatar | null) ?? DEFAULT);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function save() {
    if (!token) return;
    setState("saving");
    try {
      const r = await fetch(`${API_URL}/auth/me`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ avatar: a }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setAuth(token, d.user);
      setState("saved");
    } catch {
      setState("error");
    }
  }

  const swatches = (key: "bg" | "fg") => (
    <div className="flex flex-wrap gap-1.5">
      {AVATAR_COLORS.map((c) => (
        <button key={c} type="button" aria-label={`${key === "bg" ? "Background" : "Icon"} colour ${c}`} aria-pressed={a[key] === c} disabled={(key === "bg" ? a.fg : a.bg) === c}
          onClick={() => setA({ ...a, [key]: c })} className={`h-7 w-7 rounded-full border-2 disabled:opacity-20 ${a[key] === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />
      ))}
    </div>
  );

  return (
    <div className="rounded-2xl border border-white/10 bg-card/70 p-6 shadow-xl">
      <h2 className="mb-4 text-lg font-semibold">Your icon</h2>
      <div className="flex items-center gap-4"><UserAvatar avatar={a} size={64} /><p className="text-sm text-muted-foreground">Shown in rooms and next to your name.</p></div>
      <p className="mt-4 text-xs text-muted-foreground">Icon</p>
      <div className="mt-2 grid grid-cols-8 gap-1.5">
        {AVATAR_GLYPHS.map((g) => (
          <button key={g} type="button" aria-label={g} aria-pressed={a.glyph === g} onClick={() => setA({ ...a, glyph: g })}
            className={`grid h-9 w-9 place-items-center rounded-lg border ${a.glyph === g ? "border-secondary bg-white/10" : "border-white/10"}`}><TopicIcon id={g} className="h-5 w-5" /></button>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Background</p>
      <div className="mt-2">{swatches("bg")}</div>
      <p className="mt-3 text-xs text-muted-foreground">Icon colour</p>
      <div className="mt-2">{swatches("fg")}</div>
      <button onClick={save} disabled={state === "saving"} className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold disabled:opacity-60">
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save icon"}
      </button>
      {state === "error" && <p role="alert" className="mt-2 text-sm text-accent">Couldn&apos;t save your icon. Try again.</p>}
    </div>
  );
}
