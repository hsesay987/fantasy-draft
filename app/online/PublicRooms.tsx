"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, RefreshCw, Users } from "lucide-react";
import { Panel } from "../components/ui";
import { SignInGate } from "../components/SignInGate";
import { useAuth } from "../hooks/useAuth";
import { joinRoom, publicRooms, saveToken, type PublicRoom } from "../play/onlineApi";
import { FORMATS } from "../play/formats";
import { CATEGORIES } from "../play/categories";
import { limitFrom } from "../lib/plan";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type StatRoom = { code: string; name: string | null; league: string; host: string; players: number };

const formatTitle = (f: string | null) => FORMATS.find((x) => x.id === f)?.title ?? "Choosing a game";
const topicTitle = (p: string | null) => CATEGORIES.find((c) => c.id === p)?.title ?? "";

/** Rooms hosts listed publicly: anyone can browse, signed-in players can join. */
export function PublicRooms() {
  const router = useRouter();
  const { user, token } = useAuth();
  const [party, setParty] = useState<PublicRoom[] | null>(null);
  const [stat, setStat] = useState<StatRoom[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState<string | null>(null);

  const load = async () => {
    const r = await publicRooms();
    setParty(r.ok ? r.data.rooms : []);
    try {
      const s = await fetch(`${API_URL}/rooms/public`).then((x) => (x.ok ? x.json() : { rooms: [] }));
      setStat(s.rooms ?? []);
    } catch { setStat([]); }
  };
  // First load on the next tick, then every 15 seconds while the page is open.
  useEffect(() => { const first = setTimeout(load, 0); const id = setInterval(load, 15_000); return () => { clearTimeout(first); clearInterval(id); }; }, []);

  async function join(code: string) {
    setJoining(code);
    setError(null);
    const r = await joinRoom(code, user?.name?.split(" ")[0] || "Player");
    setJoining(null);
    if (limitFrom(r.status, r.data)) return;
    if (!r.ok) return setError(r.data.error ?? "Couldn't join");
    saveToken(r.data.code, r.data.token);
    router.push(`/room/${r.data.code}`);
  }

  const empty = party !== null && !party.length && !stat.length;
  return (
    <Panel title="Public rooms" hint="Rooms hosts opened to anyone. Host your own by choosing Public when you create one.">
      {!token && <div className="mb-3"><SignInGate what="join public rooms" /></div>}
      {error && <p role="alert" className="mb-2 text-sm text-accent">{error}</p>}
      {party === null ? <p className="text-sm text-muted-foreground">Looking for rooms…</p> : empty ? (
        <p className="text-sm text-muted-foreground">No public rooms right now. Host one and it shows up here.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {party.map((r) => (
            <li key={r.code} className="surface flex items-center gap-3 p-3">
              <Globe className="h-5 w-5 shrink-0 text-secondary" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{formatTitle(r.format)}{r.pool ? ` · ${topicTitle(r.pool)}` : ""}</div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="h-3 w-3" aria-hidden /> {r.players}/{r.seats} · hosted by {r.host}</div>
              </div>
              <button disabled={!token || joining === r.code} onClick={() => join(r.code)} className="min-h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-black disabled:opacity-50">{joining === r.code ? "Joining…" : "Join"}</button>
            </li>
          ))}
          {stat.map((r) => (
            <li key={r.code} className="surface flex items-center gap-3 p-3">
              <Globe className="h-5 w-5 shrink-0 text-secondary" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{r.league} stat draft{r.name ? ` · ${r.name}` : ""}</div>
                <div className="text-xs text-muted-foreground">{r.players} in the room · hosted by {r.host}</div>
              </div>
              <button disabled={!token} onClick={() => router.push(`/room/${r.code}`)} className="min-h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-black disabled:opacity-50">Join</button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={load} className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><RefreshCw className="h-3 w-3" aria-hidden /> Refresh</button>
    </Panel>
  );
}
