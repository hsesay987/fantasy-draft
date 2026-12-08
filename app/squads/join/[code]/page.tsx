"use client";

// An invite link: shows the squad's name, then joins it. Signed-out players sign in first and come back here.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Button, PageHeader, PageShell, Panel } from "../../../components/ui";
import { useAuth } from "../../../hooks/useAuth";
import { groupsApi } from "../../../lib/groupsApi";

export default function JoinSquadPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { token } = useAuth();
  const router = useRouter();
  const [squad, setSquad] = useState<{ name: string; members: number } | null | "missing">(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    groupsApi.preview(code).then((r) => live && setSquad(r.ok ? r.data.group : "missing"));
    return () => { live = false; };
  }, [code]);

  async function join() {
    if (!token || busy) return;
    setBusy(true);
    const r = await groupsApi.join(token, code);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/squads/${r.data.group.id}`);
  }

  return (
    <PageShell width="sm">
      <PageHeader title="Join a squad" icon={Users} />
      <Panel>
        {squad === null ? <p className="text-muted-foreground">Loading…</p> : squad === "missing" ? (
          <p className="text-muted-foreground">That invite link doesn&apos;t work any more. Ask your friend for a new one.</p>
        ) : (
          <>
            <p className="text-lg">You&apos;re invited to <b className="break-words">{squad.name}</b> ({squad.members} {squad.members === 1 ? "person" : "people"}).</p>
            {token ? (
              <Button onClick={join} disabled={busy} className="min-h-11 rounded-xl px-5 font-semibold disabled:opacity-50">{busy ? "Joining…" : "Join the squad"}</Button>
            ) : (
              <Link href={`/login?next=${encodeURIComponent(`/squads/join/${code}`)}`} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white">Sign in to join</Link>
            )}
            {error && <p role="alert" className="text-sm text-accent">{error}</p>}
          </>
        )}
      </Panel>
    </PageShell>
  );
}
