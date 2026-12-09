"use client";

// One squad: start a room for everyone, plan game nights, and see who's in. The owner also manages the squad.
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Users } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { groupsApi, type NightForm, type Squad } from "../../lib/groupsApi";
import { createRoom, saveToken } from "../../play/onlineApi";
import { loadPrefs } from "../../play/storage";
import { NightCard } from "../NightCard";
import { NightEditor } from "../NightEditor";
import { AddFriends } from "../AddFriends";
import { SquadBoard } from "../SquadBoard";

export default function SquadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { token, user, ready } = useAuth();
  const router = useRouter();
  const [squad, setSquad] = useState<Squad | null | "missing">(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [rename, setRename] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const r = await groupsApi.view(token, id);
    setSquad(r.ok ? r.data.group : "missing");
  }, [token, id]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    groupsApi.view(token, id).then((r) => live && setSquad(r.ok ? r.data.group : "missing"));
    return () => { live = false; };
  }, [token, id]);

  if (!ready)
    return (
      <PageShell width="md">
        <PageHeader title="Squad" icon={Users} />
        <p className="text-muted-foreground">Loading…</p>
      </PageShell>
    );
  if (!token)
    return (
      <PageShell width="md">
        <PageHeader title="Squad" icon={Users} />
        <Panel><Link href={`/login?next=${encodeURIComponent(`/squads/${id}`)}`} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white">Sign in to see your squad</Link></Panel>
      </PageShell>
    );
  if (squad === null) return <PageShell width="md"><p className="text-muted-foreground">Loading…</p></PageShell>;
  if (squad === "missing")
    return (
      <PageShell width="md">
        <PageHeader title="Squad not found" icon={Users} back={{ href: "/squads", label: "Squads" }} />
        <Panel><p className="text-muted-foreground">That squad doesn&apos;t exist, or you&apos;re not in it.</p></Panel>
      </PageShell>
    );

  const origin = typeof window === "undefined" ? "https://toppic.io" : window.location.origin;
  const invite = `${origin}/squads/join/${squad.inviteCode}`;
  const myName = (user?.username ?? loadPrefs().name ?? "Host").slice(0, 20);

  /** Opens a room (with the prepared deck if there is one), then tells the squad. If someone beat us to it, go to theirs. */
  async function openRoom(tell: (code: string) => ReturnType<typeof groupsApi.room>, deck?: { slug: string; format: string } | null): Promise<string | null> {
    const pool = deck ? `custom:${deck.slug}` : null;
    let made = deck && pool ? await createRoom({ format: deck.format, pool, pools: [pool], opts: deck.format === "npat" ? { npatStyle: "question" } : {} } as never, myName) : null;
    if (!made || !made.ok) made = await createRoom(null, myName);
    if (!made.ok) return made.data.error ?? "Couldn't open a room.";
    saveToken(made.data.code, made.data.token);
    const r = await tell(made.data.code);
    if (!r.ok) return r.error;
    router.push(`/room/${r.data.room}`);
    return null;
  }

  async function startRoom() {
    setBusy(true);
    setMsg(await openRoom((code) => groupsApi.room(token!, id, code)));
    setBusy(false);
  }

  async function saveNight(n: NightForm, nightId?: string) {
    const r = nightId ? await groupsApi.edit(token!, nightId, n) : await groupsApi.plan(token!, id, n);
    if (!r.ok) return r.error;
    setEditing(null);
    await load();
    return null;
  }

  async function doOwner(action: "leave" | "delete" | "invite") {
    const r = action === "leave" ? await groupsApi.leave(token!, id) : action === "delete" ? await groupsApi.remove(token!, id) : await groupsApi.newInvite(token!, id);
    if (!r.ok) return setMsg(r.error);
    setConfirm(null);
    if (action === "invite") return load();
    router.push("/squads");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMsg("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  return (
    <PageShell width="md">
      <PageHeader title={squad.name} subtitle={`${squad.members.length} ${squad.members.length === 1 ? "person" : "people"}`} icon={Users} back={{ href: "/squads", label: "Squads" }} />

      <Panel title="Play now" hint="Start a room and everyone in the squad sees it here.">
        {squad.room ? (
          <a href={`/room/${squad.room}`} className="inline-flex min-h-12 items-center rounded-xl bg-accent px-6 font-semibold text-black">Join the squad&apos;s room ({squad.room})</a>
        ) : (
          <Button variant="accent" onClick={startRoom} disabled={busy} className="min-h-12 rounded-xl px-6 font-semibold disabled:opacity-50">{busy ? "Opening…" : "Start a room"}</Button>
        )}
      </Panel>

      <Panel title="Game nights" hint="Plan a night once or on repeat. Everyone says if they're coming, and the room opens an hour before.">
        <div className="space-y-3">
          {squad.nights.map((n) => editing === n.id
            ? <NightEditor key={n.id} token={token} night={n} onSave={(f) => saveNight(f, n.id)} onClose={() => setEditing(null)} />
            : <NightCard key={n.id} night={n} squad={squad.name} url={`${origin}/squads/${id}`}
                onAnswer={async (a) => { const r = await groupsApi.rsvp(token, n.id, a); if (!r.ok) setMsg(r.error); await load(); }}
                onOpenRoom={() => openRoom((code) => groupsApi.nightRoom(token, n.id, code), n.deck)}
                onEdit={() => setEditing(n.id)}
                onCancel={async () => { const r = await groupsApi.cancel(token, n.id); if (!r.ok) setMsg(r.error); await load(); }} />)}
          {squad.nights.length === 0 && editing !== "new" && <p className="text-muted-foreground">No game nights planned yet.</p>}
          {editing === "new"
            ? <NightEditor token={token} onSave={(f) => saveNight(f)} onClose={() => setEditing(null)} />
            : <Button variant="ghost" onClick={() => setEditing("new")} className="min-h-11 rounded-xl px-5">Plan a game night</Button>}
        </div>
      </Panel>

      <Panel title="Leaderboards" hint="Who's ahead in the squad, game by game and topic by topic.">
        <SquadBoard token={token} id={id} />
      </Panel>

      <Panel title="Who's in">
        <ul className="space-y-2">
          {squad.members.map((m) => (
            <li key={m.key} className="flex min-h-11 flex-wrap items-center gap-2">
              <Link href={`/u/${encodeURIComponent(m.name)}`} className="min-w-0 break-words font-semibold hover:underline">{m.name}</Link>
              {m.owner && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs">Owner</span>}
              {m.me && <span className="text-sm text-muted-foreground">you</span>}
              {squad.owner && !m.me && (confirm === m.key ? (
                <span className="ml-auto flex flex-wrap items-center gap-2 text-sm">
                  Remove {m.name}?
                  <Button variant="accent" onClick={async () => { const r = await groupsApi.kick(token, id, m.key); if (!r.ok) setMsg(r.error); setConfirm(null); await load(); }} className="min-h-10 rounded-xl px-3">Remove</Button>
                  <Button variant="ghost" onClick={() => setConfirm(null)} className="min-h-10 rounded-xl px-3">Keep</Button>
                </span>
              ) : <Button variant="ghost" onClick={() => setConfirm(m.key)} className="ml-auto min-h-10 rounded-xl px-3 text-sm">Remove</Button>)}
            </li>
          ))}
        </ul>
        <AddFriends token={token} id={id} onAdded={load} />
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Invite link. Anyone with it can join.</p>
          <div className="flex flex-wrap gap-2">
            <input readOnly value={invite} onFocus={(e) => e.target.select()} className={`${controlCls} min-w-0 flex-1 text-sm`} aria-label="Invite link" />
            <Button variant="ghost" onClick={copy} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4"><Copy className="h-4 w-4" aria-hidden />{copied ? "Copied" : "Copy"}</Button>
          </div>
          {squad.owner && <button type="button" onClick={() => doOwner("invite")} className="text-sm text-secondary underline">Make a new link (the old one stops working)</button>}
        </div>
      </Panel>

      <Panel title="Squad">
        {squad.owner && (rename === null ? (
          <Button variant="ghost" onClick={() => setRename(squad.name)} className="min-h-11 rounded-xl px-4">Rename</Button>
        ) : (
          <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await groupsApi.rename(token, id, rename); if (!r.ok) return setMsg(r.error); setRename(null); await load(); }}>
            <input className={`${controlCls} min-w-0 flex-1`} value={rename} maxLength={40} onChange={(e) => setRename(e.target.value)} aria-label="Squad name" />
            <Button type="submit" className="min-h-11 rounded-xl px-4">Save</Button>
            <Button type="button" variant="ghost" onClick={() => setRename(null)} className="min-h-11 rounded-xl px-4">Cancel</Button>
          </form>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          {confirm === "leave" ? (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              {squad.members.length === 1 ? "You're the last one. Leaving deletes the squad." : squad.owner ? "Leave? The person who joined first becomes the owner." : "Leave this squad?"}
              <Button variant="accent" onClick={() => doOwner("leave")} className="min-h-10 rounded-xl px-3">Leave</Button>
              <Button variant="ghost" onClick={() => setConfirm(null)} className="min-h-10 rounded-xl px-3">Stay</Button>
            </span>
          ) : confirm === "delete" ? (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              Delete the squad and all its game nights for everyone?
              <Button variant="accent" onClick={() => doOwner("delete")} className="min-h-10 rounded-xl px-3">Delete</Button>
              <Button variant="ghost" onClick={() => setConfirm(null)} className="min-h-10 rounded-xl px-3">Keep</Button>
            </span>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setConfirm("leave")} className="min-h-11 rounded-xl px-4">Leave squad</Button>
              {squad.owner && <Button variant="ghost" onClick={() => setConfirm("delete")} className="min-h-11 rounded-xl px-4">Delete squad</Button>}
            </>
          )}
        </div>
      </Panel>
      {msg && <p role="alert" className="text-sm text-accent">{msg}</p>}
    </PageShell>
  );
}
