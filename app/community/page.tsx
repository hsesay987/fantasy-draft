"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FolderHeart, ListOrdered, Flame, Layers, PenLine, Trophy, Vote, Waves, MessageSquareOff, Shuffle, Type, Target } from "lucide-react";
import { GameTile, PageHeader, PageShell, Section } from "../components/ui";
import { customApi, type GameCard } from "../lib/communityApi";
import { CUSTOM_KINDS, customKind } from "../topicDraft/custom";
import { MatureToggle, useShowMature } from "./mature";
import { communityBadge, popularity } from "./popularity";

const KIND_ICON = { draft: Layers, summit: Trophy, hotair: Flame, vote: Vote, insync: Waves, sayless: MessageSquareOff, dodge: Shuffle, npat: Type, criteria: Target } as const;

/** Games and decks players wrote and published, and the way in to making your own. */
export default function CommunityPage() {
  const [games, setGames] = useState<GameCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [mature, setMature] = useShowMature();

  useEffect(() => {
    let live = true;
    customApi.browse(mature ? { mature: "1" } : {}).then((r) => {
      if (!live) return;
      setFailed(!r.ok);
      if (r.ok) setGames(r.data.games);
    });
    return () => { live = false; };
  }, [mature]);

  return (
    <PageShell width="lg" className="space-y-10">
      <PageHeader title="Community" subtitle="Games, decks and ranked lists made by players. Make your own, or vote on everything in Rankings." icon={PenLine}>
        <div className="flex flex-wrap gap-2">
          <Link href="/rankings" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white"><ListOrdered className="h-4 w-4" />Rankings</Link>
          <Link href="/creations" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold"><FolderHeart className="h-4 w-4" />My creations</Link>
        </div>
      </PageHeader>

      <Section title="Make your own" hint="Needs a free account. Write it, publish it, and anyone can play it.">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CUSTOM_KINDS.map((k) => <GameTile key={k.kind} title={k.title} blurb={k.blurb} icon={KIND_ICON[k.kind]} tint="custom" href={`/create/${k.kind}`} />)}
        </div>
      </Section>

      <Section title="Published by players" hint="Most played first.">
        <div className="mb-4"><MatureToggle on={mature} onChange={setMature} /></div>
        {failed ? (
          <p className="surface p-5 text-sm text-muted-foreground">Couldn&apos;t load community games right now. Try again in a moment.</p>
        ) : games === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : games.length === 0 ? (
          <p className="surface p-5 text-sm text-muted-foreground">Nobody has published a game yet.</p>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <GameTile key={g.slug} href={`/community/${g.slug}`} title={g.title} blurb={g.description || g.summary} icon={KIND_ICON[g.kind]} tint="custom"
                badge={[communityBadge(g), g.mature ? "18+" : "", g.featured ? "Community pick" : g.preApproved ? "Pre-approved" : "", customKind(g.kind)?.title].filter(Boolean).join(" · ")} meta={`by ${g.author} · ${popularity(g)}`} />
            ))}
          </div>
        )}
      </Section>
    </PageShell>
  );
}
