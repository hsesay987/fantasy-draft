"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FolderHeart, ListOrdered, Flame, Layers, PenLine, Trophy, Vote, Waves, MessageSquareOff, Shuffle, Type, Target } from "lucide-react";
import { Button, controlCls, GameTile, PageHeader, PageShell, Section } from "../components/ui";
import { customApi, type GameCard } from "../lib/communityApi";
import { CUSTOM_KINDS, customKind, type CustomKind } from "../topicDraft/custom";
import { MatureToggle, useShowMature } from "./mature";
import { communityBadge, popularity } from "./popularity";

const KIND_ICON = { draft: Layers, summit: Trophy, hotair: Flame, vote: Vote, insync: Waves, sayless: MessageSquareOff, dodge: Shuffle, npat: Type, criteria: Target } as const;

/** Games and decks players wrote and published, and the way in to making your own. */
export default function CommunityPage() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<CustomKind | null>(null);
  const [sort, setSort] = useState<"popular" | "new" | "top">("popular");
  const [list, setList] = useState<{ games: GameCard[]; more: boolean; page: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mature, setMature] = useShowMature();
  /** Which search the list on screen answers, so a slow older page never lands in a newer list. */
  const current = useRef("");

  const query = { sort, ...(kind ? { kind } : {}), ...(q.trim() ? { q: q.trim() } : {}), ...(mature ? { mature: "1" as const } : {}) };
  const id = JSON.stringify(query);
  useEffect(() => {
    let live = true;
    current.current = id;
    const wait = setTimeout(async () => {
      const r = await customApi.browse(JSON.parse(id));
      if (!live) return;
      setFailed(!r.ok);
      if (r.ok) setList({ ...r.data, page: 0 });
    }, q ? 300 : 0);
    return () => { live = false; clearTimeout(wait); };
    // The query string holds everything the search depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const loadMore = async () => {
    if (!list || busy) return;
    setBusy(true);
    const page = list.page + 1;
    const r = await customApi.browse({ ...query, page: String(page) });
    setBusy(false);
    if (current.current !== id || !r.ok) return;
    setList((l) => l && { games: [...l.games, ...r.data.games.filter((g) => !l.games.some((x) => x.slug === g.slug))], more: r.data.more, page });
  };
  const games = list?.games ?? null;
  const filtered = !!kind || !!q.trim();

  return (
    <PageShell width="lg" className="space-y-10">
      <PageHeader title="Community" subtitle="Games, decks and ranked lists made by players. Make your own, or vote on everything in Rankings." icon={PenLine}>
        <div className="flex flex-wrap gap-2">
          <Link href="/rankings" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white"><ListOrdered className="h-4 w-4" />Rankings</Link>
          <Link href="/creations" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold"><FolderHeart className="h-4 w-4" />My creations</Link>
        </div>
      </PageHeader>

      <Section title="Published by players" hint="Pick one and play it alone, against AI or in a room.">
        <div className="mb-4 space-y-3">
          <input className={controlCls} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search games: pizza, 90s, villains…" aria-label="Search community games" maxLength={40} />
          <div className="grid grid-cols-2 gap-2">
            <select className={controlCls} value={kind ?? ""} onChange={(e) => setKind((e.target.value || null) as CustomKind | null)} aria-label="Kind of game">
              <option value="">All kinds</option>
              {CUSTOM_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.title}</option>)}
            </select>
            <select className={controlCls} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Order">
              <option value="popular">Most played</option>
              <option value="top">Best liked</option>
              <option value="new">Newest</option>
            </select>
          </div>
          <MatureToggle on={mature} onChange={setMature} />
        </div>
        {failed ? (
          <p className="surface p-5 text-sm text-muted-foreground">Couldn&apos;t load community games right now. Try again in a moment.</p>
        ) : games === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : games.length === 0 ? (
          <p className="surface p-5 text-sm text-muted-foreground" role="status">{filtered ? "No games match. Try another word or kind." : "Nobody has published a game yet."}</p>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <GameTile key={g.slug} href={`/community/${g.slug}`} title={g.title} blurb={g.description || g.summary} icon={KIND_ICON[g.kind]} tint="custom"
                badge={[communityBadge(g), g.mature ? "18+" : "", g.featured ? "Community pick" : g.preApproved ? "Pre-approved" : "", customKind(g.kind)?.title].filter(Boolean).join(" · ")} meta={`by ${g.author} · ${popularity(g)}`} />
            ))}
          </div>
        )}
        {!failed && list?.more && <div className="mt-4 flex justify-center"><Button variant="ghost" disabled={busy} onClick={() => void loadMore()}>{busy ? "Loading…" : "Show more"}</Button></div>}
      </Section>

      <Section title="Make your own" hint="Needs a free account. Write it, publish it, and anyone can play it.">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CUSTOM_KINDS.map((k) => <GameTile key={k.kind} title={k.title} blurb={k.blurb} icon={KIND_ICON[k.kind]} tint="custom" href={`/create/${k.kind}`} />)}
        </div>
      </Section>
    </PageShell>
  );
}
