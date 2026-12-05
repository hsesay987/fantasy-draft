"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, Sparkles, Users } from "lucide-react";
import { CATEGORIES } from "../play/categories";
import { featuredDaily, type DailyEntry } from "../lib/dailyGames";
import { todayKey } from "../lib/daily";
import { rankApi, customApi } from "../lib/communityApi";
import { TopicIcon } from "./icons/TopicIcon";

type Pick = { title: string; blurb: string; href: string };

/** The home page's three picks: a featured draft topic and today's featured daily (both change daily), and the community's top creation. */
export function FeaturedRow() {
  const [day, setDay] = useState<string | null>(null);
  const [community, setCommunity] = useState<Pick | null>(null);
  // The date comes from this browser's clock, so the picks are made after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDay(todayKey()), []);
  useEffect(() => {
    let live = true;
    (async () => {
      const r = await rankApi.hub();
      const top = r.ok ? r.data.top[0] ?? r.data.newest[0] : null;
      if (top) { if (live) setCommunity({ title: top.title, blurb: `Ranking by ${top.author} · ${top.votes} votes`, href: `/rankings/${top.slug}` }); return; }
      const g = await customApi.browse({ sort: "top" });
      const game = g.ok ? g.data.games[0] : null;
      if (game && live) setCommunity({ title: game.title, blurb: `By ${game.author} · ${game.plays} plays`, href: `/community/${game.slug}` });
    })();
    return () => { live = false; };
  }, []);

  const topics = CATEGORIES.filter((c) => !c.hidden);
  const n = day ? Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) : 0;
  const draft = topics.length ? topics[n % topics.length]! : null;
  const daily: DailyEntry | null = day ? featuredDaily(day) : null;

  const card = (label: string, Icon: typeof Sparkles, body: React.ReactNode, href: string | null) => (
    <div className="surface flex flex-col gap-2 p-5">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-secondary"><Icon className="h-4 w-4" aria-hidden /> {label}</p>
      {href ? <Link href={href} className="group flex flex-1 flex-col gap-1 hover:opacity-90">{body}</Link> : <div className="flex flex-1 flex-col gap-1">{body}</div>}
    </div>
  );

  return (
    <section aria-labelledby="featured-heading" className="space-y-4">
      <h2 id="featured-heading" className="text-2xl">Featured today</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {card("Featured draft", Sparkles, draft ? <><span className="flex items-center gap-2 text-xl font-semibold"><TopicIcon id={draft.id} className="h-6 w-6" />{draft.title}</span><span className="text-sm text-muted-foreground">{draft.blurb}</span></> : null, draft ? `/category/${draft.id}` : null)}
        {card("Daily", CalendarDays, daily ? <><span className="text-xl font-semibold">{daily.title}</span><span className="text-sm text-muted-foreground">Today&apos;s puzzle, the same for everyone.</span></> : <span className="text-sm text-muted-foreground">Loading…</span>, daily?.href ?? null)}
        {card("Community", Users, community ? <><span className="text-xl font-semibold">{community.title}</span><span className="text-sm text-muted-foreground">{community.blurb}</span></> : <span className="text-sm text-muted-foreground">Rankings and games made by players. <Link href="/community" className="text-secondary underline">Browse the community</Link></span>, community?.href ?? null)}
      </div>
    </section>
  );
}
