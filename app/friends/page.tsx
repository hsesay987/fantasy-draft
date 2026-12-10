"use client";

// Your friends: add someone by username, answer requests, and see who's ahead among you on one leaderboard.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { friendsApi, type Friends } from "../lib/friendsApi";
import { SquadBoard } from "../squads/SquadBoard";

const rowCls = "flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2";
const smallBtn = "min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50";

export default function FriendsPage() {
  const { token, ready } = useAuth();
  const [data, setData] = useState<Friends | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!token) return;
    const r = await friendsApi.list(token);
    setData(r.ok ? r.data : { friends: [], incoming: [], outgoing: [] });
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let live = true;
    friendsApi.list(token).then((r) => live && setData(r.ok ? r.data : { friends: [], incoming: [], outgoing: [] }));
    return () => { live = false; };
  }, [token]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !name.trim() || busy) return;
    setBusy(true);
    const r = await friendsApi.ask(token, name);
    setBusy(false);
    if (!r.ok) return setNote({ text: r.error, error: true });
    setNote({ text: r.data.result === "friends" ? `You and ${r.data.name} are friends.` : `Request sent to ${r.data.name}.`, error: false });
    setName("");
    reload();
  }

  async function act(run: () => Promise<{ ok: boolean; error?: string }>) {
    if (busy) return;
    setBusy(true);
    const r = await run();
    setBusy(false);
    setConfirm(null);
    if (!r.ok) setNote({ text: r.error ?? "Something went wrong. Try again.", error: true });
    reload();
  }

  if (!ready)
    return (
      <PageShell width="sm">
        <PageHeader title="Friends" subtitle="Add the people you play with and see who's ahead." icon={UserPlus} />
        <p className="text-muted-foreground">Loading…</p>
      </PageShell>
    );
  if (!token)
    return (
      <PageShell width="sm">
        <PageHeader title="Friends" subtitle="Add the people you play with and see who's ahead." icon={UserPlus} />
        <Panel>
          <p className="text-muted-foreground">Sign in to add friends, compare scores and add them to your squads.</p>
          <Link href="/login?next=/friends" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white">Sign in</Link>
        </Panel>
      </PageShell>
    );

  return (
    <PageShell width="sm">
      <PageHeader title="Friends" subtitle="Add the people you play with and see who's ahead." icon={UserPlus} />

      <Panel title="Add a friend" hint="Type their username. They'll see your request here and can accept it.">
        <form onSubmit={ask} className="flex flex-wrap gap-2">
          <input className={`${controlCls} min-w-0 flex-1`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Username" aria-label="Username" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <Button type="submit" disabled={!name.trim() || busy} className="min-h-11 rounded-xl px-5 font-semibold disabled:opacity-50">Send request</Button>
        </form>
        {note && <p role={note.error ? "alert" : "status"} className={`text-sm ${note.error ? "text-accent" : "text-secondary"}`}>{note.text}</p>}
      </Panel>

      {!!data?.incoming.length && (
        <Panel title="Asking to be your friend">
          <ul className="space-y-2">
            {data.incoming.map((f) => (
              <li key={f.id} className={rowCls}>
                <Link href={`/u/${encodeURIComponent(f.name)}`} className="min-w-0 break-words font-semibold hover:underline">{f.name}</Link>
                <span className="flex gap-2">
                  <Button onClick={() => act(() => friendsApi.accept(token, f.id))} disabled={busy} className={smallBtn}>Accept</Button>
                  <Button variant="ghost" onClick={() => act(() => friendsApi.remove(token, f.id))} disabled={busy} className={smallBtn}>Decline</Button>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Your friends">
        {data == null ? <p className="text-muted-foreground">Loading…</p> : data.friends.length === 0 ? (
          <p className="text-muted-foreground">No friends yet. Add someone by username above.</p>
        ) : (
          <ul className="space-y-2">
            {data.friends.map((f) => (
              <li key={f.id} className={rowCls}>
                <Link href={`/u/${encodeURIComponent(f.name)}`} className="min-w-0 break-words font-semibold hover:underline">{f.name}</Link>
                {confirm === f.id ? (
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    Remove {f.name}?
                    <Button variant="accent" onClick={() => act(() => friendsApi.remove(token, f.id))} disabled={busy} className={smallBtn}>Remove</Button>
                    <Button variant="ghost" onClick={() => setConfirm(null)} className={smallBtn}>Keep</Button>
                  </span>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirm(f.id)} className={smallBtn}>Remove</Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!!data?.friends.length && <p className="text-sm text-muted-foreground">Add a friend to a squad from the squad&apos;s page.</p>}
      </Panel>

      {!!data?.outgoing.length && (
        <Panel title="Waiting for an answer">
          <ul className="space-y-2">
            {data.outgoing.map((f) => (
              <li key={f.id} className={rowCls}>
                <span className="min-w-0 break-words">{f.name}</span>
                <Button variant="ghost" onClick={() => act(() => friendsApi.remove(token, f.id))} disabled={busy} className={smallBtn}>Cancel</Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Leaderboards" hint="You and your friends, game by game and topic by topic.">
        <SquadBoard token={token} />
      </Panel>
    </PageShell>
  );
}
