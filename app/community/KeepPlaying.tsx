"use client";

// What comes after a community game: the same pool as another game or judged another way, a vote, and more to play.
// Solo it starts the next game here; in a room only the host gets the controls, and everyone can vote.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Button, Chip } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { track } from "../lib/analytics";
import { customApi, type GameCard, type GameFull } from "../lib/communityApi";
import { formatMeta } from "../play/formats";
import { saveSetup } from "../play/storage";
import type { FormatId, GameSetup } from "../play/types";
import { checkCustom, customKind, type CustomDraft } from "../topicDraft/custom";
import { useShowMature } from "./mature";
import { lensOf, localCommunityGame, nextUp, playedSlugs, rememberPlayed, slugOfPool } from "./play";
import { popularity } from "./popularity";

type RoomHost = { play: (slug: string, format: FormatId, lens: number) => void; open: (g: GameCard) => void; busy: boolean };

export function KeepPlaying({ setup, room }: { setup: GameSetup; /** In a room: the host's controls, or "guest" for everyone else. */ room?: RoomHost | "guest" }) {
  const slug = slugOfPool(setup.pool)!;
  const { token } = useAuth();
  const [mature] = useShowMature();
  const [game, setGame] = useState<GameFull | null>(null);
  const [more, setMore] = useState<GameCard[]>([]);
  const [mine, setMine] = useState<1 | -1 | 0>(0);
  const [msg, setMsg] = useState<string | null>(null);
  const host = room && room !== "guest" ? room : null;
  const canStart = !room || !!host;

  useEffect(() => {
    let live = true;
    const played = playedSlugs();
    rememberPlayed(slug);
    void (async () => {
      const r = await customApi.open(slug, token);
      if (!live) return;
      const kind = r.ok ? r.data.game.kind : undefined;
      if (r.ok) setGame(r.data.game);
      if (!canStart || (room && kind !== "draft")) return; // a room plays drafts from here; its other decks have their own picker
      const adult = mature ? { mature: "1" as const } : {};
      const lists = await Promise.all([customApi.browse({ ...(kind ? { kind } : {}), ...adult }), ...(room ? [] : [customApi.browse(adult)])]);
      if (live) setMore(nextUp(lists.flatMap((l) => (l.ok ? l.data.games : [])), { slug, kind }, played));
    })();
    return () => { live = false; };
    // The room prop is rebuilt on every snapshot; only who may start changes what loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, token, mature, canStart]);

  const checked = game ? checkCustom({ kind: game.kind, title: game.title, description: game.description, content: game.content }) : null;
  const data = checked?.ok ? checked.data : null;
  const kind = game ? customKind(game.kind) : undefined;
  const formats = canStart && data && (!room || game!.kind === "draft") ? (kind?.formats ?? []).filter((f) => f !== setup.format) : [];
  const lens = lensOf(setup.mission.id);
  const lenses = canStart && data && game!.kind === "draft" ? (data.content as CustomDraft).lenses.map((l, i) => ({ title: l.title, i })).filter((l) => l.i !== lens) : [];

  const start = (format: FormatId, nextLens: number) => {
    if (!data || host?.busy) return;
    track("community_keep_playing", { what: format === setup.format ? "lens" : "format", format, room: !!room });
    if (host) return host.play(slug, format, nextLens);
    saveSetup(localCommunityGame(data, slug, { format, players: setup.players, aiPlayers: setup.aiPlayers, lens: nextLens }));
    void customApi.played(slug);
    window.location.assign(`/play/${format}/game`); // a full load, as a rematch does: the route may not change
  };
  const rate = async (value: 1 | -1) => {
    if (!token) return setMsg("Sign in to vote.");
    // Show the vote at once and put the old one back if the server refuses it.
    const before = mine;
    setMine(value);
    setMsg("Thanks for voting.");
    const r = await customApi.rate(token, slug, value);
    if (!r.ok) {
      setMine(before);
      return setMsg(r.error);
    }
  };

  const votable = game && !game.mine && game.status === "published";
  if (!formats.length && !lenses.length && !more.length && !votable) return null;
  return (
    <section className="mx-auto w-full max-w-3xl px-4 pb-28 md:pb-10" aria-label="Keep playing">
      <div className="surface space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto min-w-0 break-words text-2xl">{canStart ? "Keep playing" : "What did you think?"}</h2>
          {votable && (
            <div className="flex items-center gap-2" role="group" aria-label={`Vote on ${game.title}`}>
              <Button variant={mine === 1 ? "primary" : "ghost"} onClick={() => rate(1)} aria-label="Thumbs up" aria-pressed={mine === 1}><ThumbsUp className="h-4 w-4" aria-hidden /></Button>
              <Button variant={mine === -1 ? "accent" : "ghost"} onClick={() => rate(-1)} aria-label="Thumbs down" aria-pressed={mine === -1}><ThumbsDown className="h-4 w-4" aria-hidden /></Button>
            </div>
          )}
        </div>
        {msg && <p className="text-sm text-muted-foreground" role="status">{msg} {msg.startsWith("Sign in") && <Link className="underline" href={`/login?next=/community/${slug}`}>Sign in</Link>}</p>}
        {formats.length > 0 && (
          <div className="space-y-2">
            <h3 className="break-words text-sm font-semibold text-muted-foreground">Play {game!.title} as</h3>
            <div className="flex flex-wrap gap-2">{formats.map((f) => <Chip key={f} selected={false} onClick={() => start(f, lens)}>{formatMeta(f)?.title ?? f}</Chip>)}</div>
          </div>
        )}
        {lenses.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground">Same game, judged on</h3>
            <div className="flex flex-wrap gap-2">{lenses.map((l) => <Chip key={l.i} selected={false} onClick={() => start(setup.format, l.i)}>{l.title}</Chip>)}</div>
          </div>
        )}
        {more.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground">More from the community</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {more.map((g) => {
                const inner = <><b className="block break-words">{g.title}</b><span className="block text-sm text-muted-foreground">{customKind(g.kind)?.title} · {popularity(g)}</span></>;
                const cls = "block min-h-11 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/10";
                return <li key={g.slug}>{host ? <button type="button" disabled={host.busy} className={cls} onClick={() => host.open(g)}>{inner}</button> : <Link href={`/community/${g.slug}`} className={cls}>{inner}</Link>}</li>;
              })}
            </ul>
          </div>
        )}
        {!room && <Link href="/community" className="inline-flex min-h-11 items-center text-sm text-secondary underline">See all community games</Link>}
      </div>
    </section>
  );
}
