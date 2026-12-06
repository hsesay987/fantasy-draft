// app/online/rooms/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Lock, RefreshCw, Users } from "lucide-react";
import { Button, PageHeader, PageShell } from "../../components/ui";
import { formatMeta } from "../../play/formats";
import { publicRooms, type PublicRoom } from "../../play/onlineApi";

const MATURE_KEY = "toppic:v1:rooms:mature";

/**
 * Find a room: public rooms anyone can join, newest first. Rooms with 18+ decks stay hidden unless the player asks
 * to see them. The list refreshes itself while the page is open.
 */
export default function FindRoomPage() {
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mature, setMature] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // After the first paint, so the server and browser render the same page.
    const t = setTimeout(() => { try { setMature(localStorage.getItem(MATURE_KEY) === "1"); } catch { /* storage unavailable */ } }, 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let live = true;
    publicRooms(mature).then((r) => {
      if (!live) return;
      if (r.ok) { setRooms(r.data.rooms); setError(null); } else setError(r.data.error ?? "Couldn't load rooms");
    });
    return () => { live = false; };
  }, [mature, tick]);

  const toggleMature = (on: boolean) => {
    setMature(on);
    try { localStorage.setItem(MATURE_KEY, on ? "1" : "0"); } catch { /* storage unavailable */ }
  };

  return (
    <PageShell width="md" className="space-y-6">
      <PageHeader title="Find a room" subtitle="Public rooms open to anyone. Join one and play with new people." icon={Globe} back={{ href: "/online", label: "Play online" }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mature} onChange={(e) => toggleMature(e.target.checked)} /> Show 18+ rooms</label>
        <Button variant="ghost" onClick={() => setTick((n) => n + 1)}><RefreshCw className="h-4 w-4" aria-hidden /> Refresh</Button>
      </div>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      {!rooms ? <p className="text-muted-foreground">Looking for rooms…</p> : rooms.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <p className="font-semibold">No public rooms right now.</p>
          <p className="text-sm text-muted-foreground">Start one: open a room from <Link href="/online" className="text-secondary underline">Play online</Link>, pick a game, then set the room to Public.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rooms.map((r) => {
            const meta = r.format ? formatMeta(r.format as never) : null;
            return (
              <li key={r.code} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">{r.title}{r.mature && <span className="rounded-md bg-accent/20 px-1.5 py-0.5 text-xs text-accent">18+</span>}</p>
                  <p className="text-sm text-muted-foreground">{meta?.title ?? "Game"}{r.game && r.game !== meta?.title ? ` · ${r.game}` : ""} · hosted by {r.host}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" aria-hidden /> {r.players}/{r.size}{r.status === "playing" ? " · game running" : ""}</p>
                </div>
                {r.joinable ? (
                  <Link href={`/room/${r.code}`} className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-black">Join</Link>
                ) : (
                  <span className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white/10 px-4 text-sm text-muted-foreground">{r.locked ? <><Lock className="h-4 w-4" aria-hidden /> Locked</> : r.status === "playing" ? "Playing" : "Full"}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </PageShell>
  );
}
