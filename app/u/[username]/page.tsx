"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { PageHeader, PageShell, Panel } from "../../components/ui";
import { UserAvatar } from "../../components/UserAvatar";
import { useAuth } from "../../hooks/useAuth";
import { useShowMature } from "../../community/mature";
import { gameName } from "../../lib/gameName";
import { FriendButton } from "./FriendButton";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Games = { game: string; played: number; wins: number };
type Creation = { slug: string; kind: string; title: string; plays: number; likes: number; mature: boolean };
type Profile = { username: string; avatar: unknown; joined: string; played: number; wins: number; games: Games[]; creations: Creation[] };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-03" → "Mar 2026". */
const monthOf = (ym: string) => { const [y, m] = ym.split("-"); return `${MONTHS[Number(m) - 1] ?? ""} ${y}`.trim(); };

/** A player's public page: their icon, how long they've played, their game record and what they made for the community. */
export default function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = use(params);
  const { user, token } = useAuth();
  const [showMature] = useShowMature();
  const [p, setP] = useState<Profile | null | "missing">(null);
  useEffect(() => {
    let live = true;
    fetch(`${API_URL}/profiles/${encodeURIComponent(username)}`)
      .then((r) => (r.ok ? r.json() : "missing"))
      .then((d) => live && setP(d))
      .catch(() => live && setP("missing"));
    return () => { live = false; };
  }, [username]);

  if (p === null) return <PageShell width="lg"><p className="text-muted-foreground">Loading…</p></PageShell>;
  if (p === "missing")
    return (
      <PageShell width="lg" className="space-y-4">
        <PageHeader title="No player by that name" icon={UserRound} />
        <p className="text-muted-foreground">Check the spelling. Usernames don&apos;t care about capital letters.</p>
      </PageShell>
    );

  const mine = user?.username?.toLowerCase() === p.username.toLowerCase();
  const creations = p.creations.filter((c) => showMature || !c.mature);
  return (
    <PageShell width="lg" className="space-y-6">
      <div className="flex items-center gap-4">
        <UserAvatar avatar={p.avatar} size={64} />
        <div className="min-w-0">
          <h1 className="truncate text-3xl">{p.username}</h1>
          <p className="text-sm text-muted-foreground">Playing since {monthOf(p.joined)}</p>
        </div>
        {mine && <Link href="/account" className="ml-auto text-sm text-secondary hover:underline">Edit</Link>}
        {!mine && token && <FriendButton token={token} name={p.username} />}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Games" value={p.played} />
        <Stat label="Wins" value={p.wins} />
        <Stat label="Creations" value={creations.length} />
      </div>

      <Panel title="Games">
        {!p.games.length ? <p className="text-sm text-muted-foreground">No finished games yet.</p> : (
          <ul className="divide-y divide-white/10">
            {p.games.map((g) => (
              <li key={g.game} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate font-semibold">{gameName(g.game)}</span>
                <span className="shrink-0 text-muted-foreground">{g.played} played{g.wins ? ` · ${g.wins} won` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Creations">
        {!creations.length ? <p className="text-sm text-muted-foreground">Nothing published yet.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {creations.map((c) => (
              <li key={c.slug}>
                <Link href={`/community/${c.slug}`} className="surface block p-3 hover:bg-white/10">
                  <span className="block truncate font-semibold">{c.title}{c.mature && <span className="ml-2 text-xs text-accent">18+</span>}</span>
                  <span className="text-xs text-muted-foreground">{c.plays} plays · {c.likes} likes</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PageShell>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="surface p-3 text-center">
      <b className="block text-2xl tabular-nums">{value}</b>
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
    </div>
  );
}
