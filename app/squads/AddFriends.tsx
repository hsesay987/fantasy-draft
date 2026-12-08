"use client";

// Add one of your friends to the squad straight away, no invite link needed.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "../components/ui";
import { groupsApi } from "../lib/groupsApi";

export function AddFriends({ token, id, onAdded }: { token: string; id: string; onAdded: () => void }) {
  const [friends, setFriends] = useState<{ id: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    groupsApi.addable(token, id).then((r) => live && setFriends(r.ok ? r.data.friends : []));
    return () => { live = false; };
  }, [token, id, tick]);

  async function add(friendId: string) {
    setBusy(friendId);
    const r = await groupsApi.addFriend(token, id, friendId);
    setBusy(null);
    setError(r.ok ? null : r.error);
    setTick((t) => t + 1);
    if (r.ok) onAdded();
  }

  if (friends == null) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Add a friend</p>
      {friends.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nobody else from your friends list to add. <Link href="/friends" className="text-secondary underline">Add friends</Link>
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {friends.map((f) => (
            <li key={f.id}>
              <Button variant="ghost" onClick={() => add(f.id)} disabled={busy !== null} className="min-h-11 rounded-xl px-4 text-sm">
                {busy === f.id ? "Adding…" : `+ ${f.name}`}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
    </div>
  );
}
