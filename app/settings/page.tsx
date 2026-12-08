"use client";

// Settings for everyone, signed in or not. Everything here is saved on this device, except the account links.
import Link from "next/link";
import { Settings } from "lucide-react";
import { Chip, PageHeader, PageShell, Panel } from "../components/ui";
import { useSound } from "../components/SoundProvider";
import { useAuth } from "../hooks/useAuth";
import { MatureToggle, useShowMature } from "../community/mature";
import { usePoolPrefs } from "../topicDraft/components/PoolOptions";
import { PRO_LAUNCHED } from "../topicDraft/plans";

export default function SettingsPage() {
  const { muted, volume, setMuted, setVolume, play } = useSound();
  const [mature, setMature] = useShowMature();
  const [pool, setPool] = usePoolPrefs();
  const { user } = useAuth();

  return (
    <PageShell width="sm">
      <PageHeader title="Settings" subtitle="Saved on this device." icon={Settings} />

      <Panel title="Sound">
        <div className="flex flex-wrap items-center gap-3">
          <Chip selected={!muted} onClick={() => setMuted(false)}>On</Chip>
          <Chip selected={muted} onClick={() => setMuted(true)}>Off</Chip>
          <label className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground">
            Volume
            <input type="range" min={0} max={1} step={0.1} value={volume} disabled={muted} className="min-w-0 flex-1 accent-[var(--color-primary,#7c3aed)]"
              onChange={(e) => setVolume(Number(e.target.value))} onPointerUp={() => play("click")} aria-label="Volume" />
          </label>
        </div>
      </Panel>

      <Panel title="Mature games" hint="Community games marked 18+ stay hidden unless this is on.">
        <MatureToggle on={mature} onChange={setMature} />
      </Panel>

      <Panel title="Picking from a list" hint="How the list of names looks when you pick or guess in a game.">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Chip selected={pool.mode === "browse"} onClick={() => setPool({ mode: "browse" })}>Show the whole list</Chip>
            <Chip selected={pool.mode === "search"} onClick={() => setPool({ mode: "search" })}>Search only</Chip>
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip selected={pool.stats} onClick={() => setPool({ stats: true })}>Show stats</Chip>
            <Chip selected={!pool.stats} onClick={() => setPool({ stats: false })}>Hide stats</Chip>
          </div>
          <p className="text-xs text-muted-foreground">Search only hides names until you type a couple of letters, so the list never gives the answer away. A host can set a default for a game; your choice here wins.</p>
        </div>
      </Panel>

      <Panel title="Account">
        {user ? (
          <ul className="space-y-2 text-sm">
            <li><Link className="text-secondary underline" href="/account">Username, picture and password</Link></li>
            {user.username && <li><Link className="text-secondary underline" href={`/u/${user.username}`}>Your public profile</Link></li>}
            {PRO_LAUNCHED && <li><Link className="text-secondary underline" href="/account/subscription">Plan</Link></li>}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground"><Link className="text-secondary underline" href="/login">Log in</Link> to pick a username and keep your stats.</p>
        )}
      </Panel>
    </PageShell>
  );
}
