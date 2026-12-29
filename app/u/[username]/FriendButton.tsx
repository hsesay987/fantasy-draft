"use client";

// On someone else's profile: ask them to be friends, accept their request, or show that you're friends already.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "../../components/ui";
import { friendsApi } from "../../lib/friendsApi";

type State = "none" | "friends" | "sent" | "asked";

export function FriendButton({ token, name }: { token: string; name: string }) {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const same = (n: string) => n.toLowerCase() === name.toLowerCase();
    friendsApi.list(token).then((r) => {
      if (!live || !r.ok) return;
      const d = r.data;
      setState(d.friends.some((f) => same(f.name)) ? "friends" : d.incoming.some((f) => same(f.name)) ? "asked" : d.outgoing.some((f) => same(f.name)) ? "sent" : "none");
    });
    return () => { live = false; };
  }, [token, name]);

  async function ask() {
    // Show the result at once: accepting their request makes you friends, asking sends one.
    // A failure puts the button back.
    const before = state;
    setBusy(true);
    setError(null);
    setState(before === "asked" ? "friends" : "sent");
    const r = await friendsApi.ask(token, name);
    setBusy(false);
    if (!r.ok) {
      setState(before);
      return setError(r.error);
    }
    setState(r.data.result === "friends" ? "friends" : "sent");
  }

  if (state == null) return null;
  return (
    <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
      {state === "friends" ? <Link href="/friends" className="text-sm text-secondary hover:underline">Friends</Link>
        : state === "sent" ? <span className="text-sm text-muted-foreground">Request sent</span>
        : <Button onClick={ask} disabled={busy} className="min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50">{state === "asked" ? "Accept friend" : "Add friend"}</Button>}
      {error && <p role="alert" className="text-xs text-accent">{error}</p>}
    </div>
  );
}
