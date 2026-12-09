"use client";

// Your squads: the friend groups you play with. Make one, or open one to plan game nights and start rooms.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { groupsApi, type SquadCard } from "../lib/groupsApi";

export default function SquadsPage() {
  const { token, ready } = useAuth();
  const router = useRouter();
  const [squads, setSquads] = useState<SquadCard[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let live = true;
    groupsApi.mine(token).then((r) => live && setSquads(r.ok ? r.data.groups : []));
    return () => { live = false; };
  }, [token]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !name.trim() || busy) return;
    setBusy(true);
    const r = await groupsApi.create(token, name);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/squads/${r.data.group.id}`);
  }

  if (!ready)
    return (
      <PageShell width="sm">
        <PageHeader title="Squads" subtitle="The friends you play with, in one place." icon={Users} />
        <p className="text-muted-foreground">Loading…</p>
      </PageShell>
    );
  if (!token)
    return (
      <PageShell width="sm">
        <PageHeader title="Squads" subtitle="The friends you play with, in one place." icon={Users} />
        <Panel>
          <p className="text-muted-foreground">Sign in to make a squad, plan game nights and start rooms for your friends.</p>
          <Link href="/login?next=/squads" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white">Sign in</Link>
        </Panel>
      </PageShell>
    );

  return (
    <PageShell width="sm">
      <PageHeader title="Squads" subtitle="The friends you play with, in one place." icon={Users} />
      <Panel title="Your squads">
        {squads == null ? <p className="text-muted-foreground">Loading…</p> : squads.length === 0 ? (
          <p className="text-muted-foreground">No squads yet. Make one below, or open an invite link from a friend.</p>
        ) : (
          <ul className="space-y-2">
            {squads.map((s) => (
              <li key={s.id}>
                <Link href={`/squads/${s.id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 hover:bg-white/10">
                  <b className="min-w-0 break-words">{s.name}</b>
                  <span className="shrink-0 text-sm text-muted-foreground">{s.members} {s.members === 1 ? "person" : "people"}{s.owner ? " · yours" : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Make a squad" hint="You get an invite link to send to your friends.">
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <input className={`${controlCls} min-w-0 flex-1`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Squad name" aria-label="Squad name" />
          <Button type="submit" disabled={!name.trim() || busy} className="min-h-11 rounded-xl px-5 font-semibold disabled:opacity-50">{busy ? "Making…" : "Make squad"}</Button>
        </form>
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      </Panel>
    </PageShell>
  );
}
