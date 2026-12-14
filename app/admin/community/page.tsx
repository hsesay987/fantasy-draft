// app/admin/community/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { customApi, rankApi, type AdminGame, type AiFlag, type AdminList, type GameAction, type GameFilter } from "../../lib/communityApi";
import { CUSTOM_KINDS, IN_GAME_KINDS, ROOM_DECK_KINDS, customKind, type CustomKind } from "../../topicDraft/custom";
import { fromContent } from "../../create/lines";
import { RankingsDataTab, StatTuningTab } from "./RankingsTabs";

type Tab = "games" | "lists" | "tuning" | "data";
const TABS: [Tab, string][] = [["games", "Games and decks"], ["lists", "Ranked lists"], ["tuning", "Stat tuning"], ["data", "Rankings data"]];
const tabOf = (hash: string): Tab => (TABS.find(([t]) => `#${t}` === hash)?.[0] ?? "games");

const FILTERS: [GameFilter, string][] = [["unreviewed", "Not reviewed yet"], ["reported", "Reported"], ["flagged", "Flagged by the AI check"], ["mature", "Mature (18+)"], ["hidden", "Hidden by an admin"], ["featured", "In the game"], ["all", "Everything live"]];
const PROBLEM: Record<AiFlag["problem"], string> = { wrong: "Wrong answer", unclear: "Unclear", unfit: "Doesn't fit" };
const SOURCE: Record<string, string> = { author: "by its author", filter: "by the filter", admin: "by an admin" };

type Item = { id: string; slug: string; title: string; what: string; author: string; detail: string; status: string; mature: boolean; matureSource: string | null; reports: number; reviewedAt: string | null; href: string; game?: boolean; kind?: string; featured?: boolean; aiFlags?: AiFlag[] | null; source?: string; preApproved?: boolean };

const fromGame = (g: AdminGame): Item => ({ id: g.id, slug: g.slug, title: g.title, what: customKind(g.kind)?.title ?? g.kind, author: g.author, detail: `${g.summary} · ${g.plays} plays · ${g.likes} likes, ${g.dislikes} dislikes`, status: g.status, mature: !!g.mature, matureSource: g.matureSource, reports: g.reports, reviewedAt: g.reviewedAt, href: `/community/${g.slug}`, game: true, kind: g.kind, featured: !!g.featuredAt, aiFlags: g.aiFlags, source: g.source, preApproved: !!g.preApproved });
const fromList = (l: AdminList): Item => ({ id: l.id, slug: l.slug, title: l.title, what: "Ranked list", author: l.author, detail: `${l.entries} entries · ${l.votes} votes`, status: l.status, mature: !!l.mature, matureSource: l.matureSource, reports: l.reports, reviewedAt: l.reviewedAt, href: `/rankings/${l.slug}` });

/**
 * The admin's one place for the community: everything players publish (approve it, label it 18+, hide it or remove it;
 * work is public as soon as it's published, this is the look afterwards), stat tuning and the rankings data.
 * Each tab has its own link (#games, #lists, #tuning, #data).
 */
export default function CommunityReviewPage() {
  const { user, token } = useAuth();
  const [tab, setTab] = useState<Tab>("games");
  const what = tab === "lists" ? "lists" : "games";
  const [filter, setFilter] = useState<GameFilter>("unreviewed");
  const [kind, setKind] = useState<CustomKind | "">("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    setItems(null);
    // "In the game" is games only; ranked lists fall back to everything live.
    const r = what === "games" ? await customApi.review(token, filter, kind || undefined) : await rankApi.review(token, filter === "featured" || filter === "flagged" ? "all" : filter);
    if (!r.ok) return setError(r.error);
    setItems("games" in r.data ? r.data.games.map(fromGame) : r.data.lists.map(fromList));
  }, [token, what, filter, kind]);

  useEffect(() => {
    const read = () => {
      const t = tabOf(window.location.hash);
      setTab(t);
      // "In the game" is games only.
      if (t === "lists") setFilter((f) => (f === "featured" || f === "flagged" ? "all" : f));
    };
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", read); };
  }, []);

  useEffect(() => {
    if (!user?.isAdmin || (tab !== "games" && tab !== "lists")) return;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [user?.isAdmin, load, tab]);


  async function decide(it: Item, action: GameAction) {
    if (!token) return;
    const r = it.game ? await customApi.decide(token, it.id, action) : await rankApi.decide(token, it.id, action as Exclude<GameAction, "feature" | "unfeature" | "official" | "community" | "preapprove" | "unpreapprove">);
    if (!r.ok) return setError(r.error);
    const next = "game" in r.data ? fromGame(r.data.game) : fromList(r.data.list);
    setItems((xs) => xs?.map((x) => (x.id === it.id ? next : x)) ?? null);
  }

  if (!user?.isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-foreground">
        <div className="max-w-md space-y-4 text-center"><ShieldOff className="mx-auto h-10 w-10 text-amber-300" /><p className="text-lg font-semibold">Admin access only</p><Link href="/" className="text-secondary underline">Return home</Link></div>
      </main>
    );
  }

  const sel = "min-h-10 rounded-lg border border-white/10 bg-card px-3 text-sm";
  return (
    <main className="min-h-screen p-6 text-foreground">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-secondary">{TABS.find(([t]) => t === tab)?.[1]}</h1>
        </div>
        {tab === "tuning" ? <StatTuningTab token={token!} /> : tab === "data" ? <RankingsDataTab token={token!} /> : (<>
        <div>
          <p className="max-w-[65ch] text-sm text-muted-foreground">Players&apos; games, decks and ranked lists go live as soon as they&apos;re published. Look them over here. Approve clears reports and marks it reviewed. 18+ hides it from listings unless a player turns on 18+. Hide takes it down; its author can still see and edit it, but can&apos;t put it back up. Any edit to live work puts it back under &quot;Not reviewed yet&quot;. Add to the game puts a deck into the game&apos;s own lists as a Community pick; an edit, 18+ label or hide takes it out again.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Show<br /><select className={sel} value={filter} onChange={(e) => setFilter(e.target.value as GameFilter)}>{FILTERS.filter(([v]) => what === "games" || (v !== "featured" && v !== "flagged")).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {what === "games" && <label className="text-sm">Kind<br /><select className={sel} value={kind} onChange={(e) => setKind(e.target.value as CustomKind | "")}><option value="">All kinds</option>{CUSTOM_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.title}</option>)}</select></label>}
        </div>
        {error && <p role="alert" className="text-accent">{error}</p>}
        {items == null ? <p className="text-muted-foreground">Loading…</p> : items.length === 0 ? <p className="text-muted-foreground">Nothing here.</p> : (
          <ul className="space-y-3">
            {items.map((it) => <Row key={it.id} it={it} token={token!} onDecide={(a) => decide(it, a)} />)}
          </ul>
        )}
        </>)}
      </div>
    </main>
  );
}

/** A published, non-18+ deck of a kind the game has a list for. */
const canPreApprove = (it: Item) => !!it.game && ROOM_DECK_KINDS.includes(it.kind as CustomKind) && it.status === "published" && !it.mature;
const canAdd = (it: Item) => !!it.game && IN_GAME_KINDS.includes(it.kind as CustomKind) && it.status === "published" && !it.mature;

function Row({ it, token, onDecide }: { it: Item; token: string; onDecide: (a: GameAction) => void }) {
  const [lines, setLines] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const btn = "min-h-10 rounded-lg px-4 text-sm font-semibold";

  async function view() {
    if (lines) return setLines(null);
    const r = await customApi.adminOpen(token, it.slug);
    if (!r.ok) return setLines([r.error]);
    const g = r.data.game;
    setLines(fromContent({ kind: g.kind, title: g.title, description: g.description, content: g.content as never }).body.split("\n").filter(Boolean));
  }

  return (
    <li className={`space-y-3 rounded-xl border bg-card/70 p-4 ${it.reports ? "border-amber-400/60" : "border-white/10"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">
            <Link href={it.href} className="underline-offset-2 hover:underline">{it.title}</Link>{" "}
            <span className="text-xs font-normal text-muted-foreground">· {it.what} · by {it.author}</span>
          </p>
          <p className="text-sm text-muted-foreground">{it.detail}</p>
          <p className="flex flex-wrap gap-2 text-xs">
            {it.status !== "published" && <span className="rounded bg-accent/20 px-2 py-0.5 text-accent">{it.status === "hidden" ? "Hidden" : it.status}</span>}
            {it.mature && <span className="rounded bg-white/10 px-2 py-0.5 font-bold text-secondary">18+ {it.matureSource ? SOURCE[it.matureSource] : ""}</span>}
            {it.featured && <span className="rounded bg-primary/30 px-2 py-0.5 font-semibold text-secondary">In the game</span>}
            {it.preApproved && <span className="rounded bg-secondary/20 px-2 py-0.5 font-semibold text-secondary">Pre-approved</span>}
            {it.source === "official" && <span className="rounded bg-white/10 px-2 py-0.5 font-semibold">Official</span>}
            {!!it.aiFlags?.length && <span className="rounded bg-amber-400/20 px-2 py-0.5 text-amber-300">AI check: {it.aiFlags.length} question{it.aiFlags.length === 1 ? "" : "s"}</span>}
            {it.reports > 0 && <span className="rounded bg-amber-400/20 px-2 py-0.5 text-amber-300">{it.reports} report{it.reports === 1 ? "" : "s"}</span>}
            <span className="rounded bg-white/5 px-2 py-0.5 text-muted-foreground">{it.reviewedAt ? `Reviewed ${new Date(it.reviewedAt).toLocaleDateString()}` : "Not reviewed"}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onDecide("approve")} className={`${btn} bg-primary text-white`}>{it.status === "hidden" ? "Put back up" : "Approve"}</button>
          <button type="button" onClick={() => onDecide(it.mature ? "notmature" : "mature")} className={`${btn} bg-white/10`}>{it.mature ? "Not 18+" : "Mark 18+"}</button>
          {it.featured ? <button type="button" onClick={() => onDecide("unfeature")} className={`${btn} bg-white/10`}>Take out of the game</button>
            : canAdd(it) && <button type="button" onClick={() => onDecide("feature")} className={`${btn} bg-secondary/20 text-secondary`}>Add to the game</button>}
          {it.preApproved ? <button type="button" onClick={() => onDecide("unpreapprove")} className={`${btn} bg-white/10`}>Withdraw pre-approval</button>
            : canPreApprove(it) && <button type="button" onClick={() => onDecide("preapprove")} className={`${btn} bg-secondary/20 text-secondary`} title="Hosts can plan it into a tournament lineup">Pre-approve for lineups</button>}
          {it.game && <button type="button" onClick={() => onDecide(it.source === "official" ? "community" : "official")} className={`${btn} bg-white/10`} title="Official creations lose the Community badge">{it.source === "official" ? "Tag as community" : "Mark official"}</button>}
          {it.status !== "hidden" && <button type="button" onClick={() => onDecide("hide")} className={`${btn} bg-amber-400/20 text-amber-200`}>Hide</button>}
          {confirm ? (
            <span className="flex items-center gap-2 text-sm">Remove for good?
              <button type="button" onClick={() => { setConfirm(false); onDecide("remove"); }} className={`${btn} bg-accent text-white`}>Remove</button>
              <button type="button" onClick={() => setConfirm(false)} className={`${btn} bg-white/5`}>Keep</button>
            </span>
          ) : <button type="button" onClick={() => setConfirm(true)} className={`${btn} bg-accent/80`}>Remove</button>}
        </div>
      </div>
      {!!it.aiFlags?.length && (
        <ul className="space-y-1 rounded-lg bg-amber-400/10 p-3 text-sm" aria-label="AI check">
          {it.aiFlags.map((f) => <li key={f.n}><span className="font-semibold text-amber-200">Question {f.n} · {PROBLEM[f.problem]}:</span> {f.note}</li>)}
        </ul>
      )}
      {it.game && <button type="button" onClick={view} className="text-sm text-secondary underline">{lines ? "Hide what's in it" : "See what's in it"}</button>}
      {lines && <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-white/5 p-3 text-xs leading-5">{lines.join("\n")}</pre>}
    </li>
  );
}
