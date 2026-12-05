"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ListOrdered, Plus } from "lucide-react";
import { PageHeader, PageShell, Section } from "../components/ui";
import { rankApi, type ListCard } from "../lib/communityApi";
import { ListTile } from "./parts";
import { MatureToggle, useShowMature } from "../community/mature";

type Hub = { builtIn: ListCard[]; categories: ListCard[]; top: ListCard[]; newest: ListCard[] };

/** Every ranking: TopPic's games and topics, the things inside each topic, and lists players made. */
export default function RankingsPage() {
  const [hub, setHub] = useState<Hub | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"top" | "newest">("top");
  const [mature, setMature] = useShowMature();

  useEffect(() => {
    let live = true;
    rankApi.hub(mature).then((r) => {
      if (!live) return;
      if (r.ok) setHub(r.data);
      else setFailed(true);
    });
    return () => { live = false; };
  }, [mature]);

  const grid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <PageShell width="lg" className="space-y-10">
      <PageHeader title="Rankings" subtitle="Thumb things up or down and the best rise to the top. Anyone can look; voting needs a free account." icon={ListOrdered} back={{ href: "/community", label: "Community" }}>
        <Link href="/rankings/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white"><Plus className="h-4 w-4" />Make a list</Link>
      </PageHeader>

      {failed ? <p className="surface p-5 text-sm text-muted-foreground">Couldn&apos;t load rankings right now. Try again in a moment.</p> : !hub ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <>
          <Section title="TopPic">
            <div className={grid}>{hub.builtIn.map((l) => <ListTile key={l.slug} l={l} />)}</div>
          </Section>

          <Section title="Players' lists" hint="Made by players. Make your own and it shows up here once published.">
            <div className="mb-3 flex flex-wrap gap-2">
              <div className="flex gap-2" role="tablist">
              {(["top", "newest"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${tab === t ? "bg-white/15" : "bg-white/5 text-muted-foreground"}`}>{t === "top" ? "Most voted" : "Newest"}</button>
              ))}
              </div>
              <MatureToggle on={mature} onChange={setMature} />
            </div>
            {hub[tab].length ? <div className={grid}>{hub[tab].map((l) => <ListTile key={l.slug} l={l} />)}</div> : <p className="surface p-5 text-sm text-muted-foreground">No lists yet. <Link className="underline" href="/rankings/new">Make the first one.</Link></p>}
          </Section>

          <Section title="Inside each topic" hint="Every hero, flag, film and the rest, ranked by players.">
            <div className={grid}>{hub.categories.map((l) => <ListTile key={l.slug} l={l} />)}</div>
          </Section>
        </>
      )}
    </PageShell>
  );
}
