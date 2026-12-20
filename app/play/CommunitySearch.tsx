"use client";

// TopPic's Community topic: search the published community draft pools, most played first, each with its badge and how
// well liked it is. A pick opens its community page, which has the play setup (format, lens, AI opponents, rooms).
import Link from "next/link";
import { useEffect, useState } from "react";
import { controlCls } from "../components/ui";
import { customApi, type GameCard } from "../lib/communityApi";
import { useShowMature } from "../community/mature";
import { communityBadge, popularity } from "../community/popularity";

/** `onPick`, in a room, takes the pool straight into the room instead of opening its page. */
export function CommunitySearch({ onPick, disabled }: { onPick?: (g: GameCard) => void; disabled?: boolean } = {}) {
  const [mature] = useShowMature();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; games: GameCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const id = setTimeout(async () => {
      const r = await customApi.browse({ kind: "draft", sort: "popular", ...(q.trim() ? { q: q.trim() } : {}), ...(mature ? { mature: "1" as const } : {}) });
      if (!live) return;
      if (!r.ok) return setError(r.error);
      setError(null);
      setFound({ q, games: r.data.games });
    }, q ? 300 : 0);
    return () => { live = false; clearTimeout(id); };
  }, [q, mature]);

  return (
    <div className="space-y-3">
      <input className={controlCls} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search community drafts: pizza, 90s, villains…" aria-label="Search community drafts" maxLength={40} />
      {error ? <p className="text-sm text-accent">{error}</p> : !found ? <p className="text-sm text-muted-foreground">Loading…</p> : found.games.length === 0 ? (
        <p className="text-sm text-muted-foreground">{found.q.trim() ? `No community drafts match "${found.q.trim()}".` : "No community drafts yet."} <Link href="/create/draft" className="text-secondary underline">Make one</Link></p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Community drafts">
          {found.games.map((g) => {
            const cls = "block min-h-11 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/10";
            const card = (
              <>
                <span className="flex flex-wrap items-center gap-2">
                  <b className="break-words">{g.title}</b>
                  {communityBadge(g) && <span className="rounded bg-secondary/20 px-1.5 py-0.5 text-xs font-semibold text-secondary">{communityBadge(g)}</span>}
                  {g.mature && <span className="rounded bg-accent/20 px-1.5 py-0.5 text-xs font-semibold">18+</span>}
                </span>
                <span className="block text-sm text-muted-foreground">by {g.author} · {g.summary}</span>
                <span className="block text-sm text-muted-foreground">{popularity(g)}</span>
              </>
            );
            return <li key={g.slug}>{onPick ? <button type="button" disabled={disabled} className={cls} onClick={() => onPick(g)}>{card}</button> : <Link href={`/community/${g.slug}`} className={cls}>{card}</Link>}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
