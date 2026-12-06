"use client";

import { useState } from "react";
import { Flag, Globe, Lock, Zap } from "lucide-react";
import { Button, Panel, controlCls } from "../../components/ui";
import { reportRoom, setListing, type RoomListing, type RoomSnapshot } from "../onlineApi";

const toggleCls = (on: boolean) =>
  `flex min-h-11 flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left text-sm transition ${on ? "border-accent bg-accent/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`;

/**
 * The host's room settings: list the room on Find a room so strangers can join, name it, pick how many seats,
 * lock it, and start the game the moment it fills. A room can only be listed once its game is picked.
 */
export function HostRoomSettings({ code, token, snap, cap, min, onSaved }: { code: string; token: string; snap: RoomSnapshot; cap: number; min: number; onSaved: () => void }) {
  const listing: RoomListing = snap.listing ?? { public: false, title: "", size: cap, locked: false, autoStart: false };
  const [title, setTitle] = useState(listing.title);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A saved name from the server replaces what is in the box.
  const [shown, setShown] = useState(listing.title);
  if (shown !== listing.title) { setShown(listing.title); setTitle(listing.title); }

  const save = async (patch: Partial<RoomListing>) => {
    setBusy(true);
    setError(null);
    const r = await setListing(code, token, patch);
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Couldn't save");
    onSaved();
  };
  const noGame = !snap.setup;
  const sizes = Array.from({ length: Math.max(0, cap - min + 1) }, (_, i) => min + i);

  return (
    <Panel title="Room settings" hint={noGame ? "Pick a game first. Then you can open the room to strangers." : "Public rooms show on Find a room, so anyone can join. Unlisted rooms need the code."}>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who can find this room">
        {([[false, "Unlisted", "Only people with the code"], [true, "Public", "Anyone can find and join it"]] as const).map(([on, label, hint]) => (
          <button key={label} type="button" role="radio" aria-checked={listing.public === on} disabled={busy || noGame} onClick={() => void save({ public: on })} className={`${toggleCls(listing.public === on)} disabled:opacity-50`}>
            <span className="flex items-center gap-1.5 font-semibold">{on && <Globe className="h-4 w-4" aria-hidden />}{label}</span>
            <span className="text-xs text-muted-foreground">{hint}</span>
          </button>
        ))}
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">Room name</span>
        <input className={controlCls} maxLength={40} placeholder={`${snap.me ?? "Your"}'s room`} value={title} disabled={busy || noGame}
          onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() !== (snap.listing?.title ?? "") && void save({ title: title.trim() })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">Room size</span>
        <select className={controlCls} value={Math.min(listing.size, cap)} disabled={busy || noGame || sizes.length < 2} onChange={(e) => void save({ size: Number(e.target.value) })}>
          {sizes.map((n) => <option key={n} value={n}>{n} players</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={listing.locked} disabled={busy || noGame} onClick={() => void save({ locked: !listing.locked })} className={`${toggleCls(listing.locked)} disabled:opacity-50`}>
          <span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" aria-hidden />{listing.locked ? "Locked" : "Lock room"}</span>
          <span className="text-xs text-muted-foreground">Nobody new can join</span>
        </button>
        <button type="button" aria-pressed={listing.autoStart} disabled={busy || noGame} onClick={() => void save({ autoStart: !listing.autoStart })} className={`${toggleCls(listing.autoStart)} disabled:opacity-50`}>
          <span className="flex items-center gap-1.5 font-semibold"><Zap className="h-4 w-4" aria-hidden />Start when full</span>
          <span className="text-xs text-muted-foreground">The game starts on the last seat</span>
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
    </Panel>
  );
}

/** Report a player, or the room when no player is named. Reports go to the admins. */
export function ReportButton({ code, token, target, label }: { code: string; token: string; target?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  if (state === "sent") return <span className="text-xs text-muted-foreground">Reported. Thanks.</span>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-white/10 hover:text-foreground" aria-label={target ? `Report ${target}` : "Report this room"}>
        <Flag className="h-3.5 w-3.5" aria-hidden /> {label ?? "Report"}
      </button>
    );
  const send = async () => {
    setState("sending");
    setError(null);
    const r = await reportRoom(code, token, reason, target);
    if (!r.ok) {
      setState("idle");
      return setError(r.data.error ?? "Couldn't send the report");
    }
    setState("sent");
  };
  return (
    <div className="w-full space-y-2 rounded-xl border border-white/10 bg-black/30 p-3">
      <p className="text-sm font-semibold">{target ? `Report ${target}` : "Report this room"}</p>
      <textarea className={controlCls} rows={2} maxLength={300} placeholder="What happened?" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      {error && <p role="alert" className="text-xs text-accent">{error}</p>}
      <div className="flex gap-2">
        <Button variant="accent" disabled={!reason.trim() || state === "sending"} onClick={send}>{state === "sending" ? "Sending…" : "Send report"}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}
