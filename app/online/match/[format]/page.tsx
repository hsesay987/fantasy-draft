// app/online/match/[format]/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageShell, Panel, controlCls } from "../../../components/ui";
import { PartySetup } from "../../../play/PartySetup";
import { MatchFinder } from "../../../play/views/MatchFinder";
import { usesPartySetup } from "../../../play/topicOptions";
import { loadPrefs, savePrefs } from "../../../play/storage";
import { useAuth } from "../../../hooks/useAuth";
import { PRIVATE_ONLY_FORMATS, type GameSetup } from "../../../play/types";

/**
 * Online for a party game: the same setup the host sees in a room, then a search for strangers who want that game.
 * Drafts and trivia use their own setup screen with `?match=1` instead.
 */
export default function MatchPartyPage() {
  const { format } = useParams<{ format: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setName((n) => n || (loadPrefs().name ?? "")), 0); // after the first paint, so server and browser match
    return () => clearTimeout(t);
  }, []);
  const [setup, setSetup] = useState<GameSetup | null>(null);
  const username = user?.username ?? null;

  if (!usesPartySetup(format) || PRIVATE_ONLY_FORMATS.has(format)) {
    return (
      <PageShell width="sm" className="text-center">
        <p>This game can&apos;t be played Online.</p>
        <Link href="/online" className="text-secondary underline">Back to Play online</Link>
      </PageShell>
    );
  }

  return (
    <>
      {setup && <MatchFinder setup={setup} name={username ?? name.trim()} onClose={() => setSetup(null)} />}
      <div className="mx-auto max-w-xl px-4 pt-6">
        <Panel title="Online" hint="Play with someone new. Online is new, so few people may be searching: it can take a while or find no one.">
          {username ? (
            <p className="text-sm text-muted-foreground">You play as <span className="font-semibold text-foreground">{username}</span>.</p>
          ) : (
            <input className={controlCls} maxLength={20} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" aria-invalid={nameError} />
          )}
          {nameError && <p role="alert" className="text-sm text-accent">Type a name to play as.</p>}
        </Panel>
      </div>
      <PartySetup
        format={format}
        room={{ code: "", token: "", onDone: () => {}, onCancel: () => router.push("/online") }}
        onSetup={(s) => {
          if (!username && !name.trim()) return setNameError(true);
          setNameError(false);
          if (!username) savePrefs({ name: name.trim() });
          setSetup(s);
        }}
      />
    </>
  );
}
