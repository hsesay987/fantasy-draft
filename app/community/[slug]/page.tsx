"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Flag, PenLine, Play, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import { Button, PageHeader, PageShell, Panel, controlCls } from "../../components/ui";
import { Field, Stepper } from "../../play/setupParts";
import { useAuth } from "../../hooks/useAuth";
import { customApi, type GameFull } from "../../lib/communityApi";
import { createRoom, saveToken } from "../../play/onlineApi";
import { formatMeta } from "../../play/formats";
import { loadPrefs, savePrefs, saveSetup } from "../../play/storage";
import type { FormatId } from "../../play/types";
import { localCommunityGame, roomDraftSetup } from "../play";
import { checkCustom, criteriaMissions, customKind, type CustomCriteria, type CustomDraft, type CustomGameData } from "../../topicDraft/custom";
import { catalogMeta } from "../../topicDraft/catalogs";
import { statLabel } from "../../topicDraft/stats";
import { formatsFor } from "../../play/categories";
import { previewLines } from "../preview";
import { MatureGate, useShowMature } from "../mature";
import { thumbsAfter } from "../../lib/optimistic";

const REASONS = [["offensive", "Offensive"], ["wrong", "Wrong answers"], ["spam", "Spam"], ["copied", "Copied"], ["other", "Something else"]] as const;

/** One published community game: what's in it, and a way to play it (here, or in a room). */
export default function CommunityGamePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, token } = useAuth();
  const [game, setGame] = useState<GameFull | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [bots, setBots] = useState(1);
  const [lens, setLens] = useState(0);
  const [format, setFormat] = useState<string>("");
  const [roomFormat, setRoomFormat] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<{ likes: number; dislikes: number; mine: 1 | -1 | 0 }>({ likes: 0, dislikes: 0, mine: 0 });
  const [reporting, setReporting] = useState(false);
  const [showMature, setShowMature] = useShowMature();

  useEffect(() => {
    let live = true;
    customApi.open(slug, token).then((r) => {
      if (!live) return;
      setName((n) => n || (loadPrefs().name ?? ""));
      if (!r.ok) return setError(r.error);
      setGame(r.data.game);
      setFormat(customKind(r.data.game.kind)?.formats[0] ?? "");
      setRoomFormat(customKind(r.data.game.kind)?.rooms?.[0] ?? customKind(r.data.game.kind)?.formats[0] ?? "");
      setBots(r.data.game.kind === "draft" ? 1 : 0);
      setThumbs({ likes: r.data.game.likes, dislikes: r.data.game.dislikes, mine: 0 });
    });
    return () => { live = false; };
  }, [slug, token]);

  if (error) return <PageShell width="md"><PageHeader title="Not found" subtitle={error} back={{ href: "/community", label: "Community" }} /></PageShell>;
  if (!game) return <PageShell width="md"><p className="text-sm text-muted-foreground">Loading…</p></PageShell>;
  // A mature game opens behind the age question, except for its own author.
  if (game.mature && !showMature && !game.mine) return <PageShell width="md"><MatureGate onShow={() => setShowMature(true)} back={{ href: "/community", label: "Back to Community" }} /></PageShell>;

  const meta = customKind(game.kind)!;
  const checked = checkCustom({ kind: game.kind, title: game.title, description: game.description, content: game.content });
  const data: CustomGameData | null = checked.ok ? checked.data : null;
  // Quiz answers stay hidden from players; the author sees everything in their editor.
  const lines = previewLines(game.kind, game.content, game.title, game.description);
  const me = name.trim() || "You";

  function playHere() {
    if (!data) return;
    savePrefs({ name: me });
    const aiPlayers = Array.from({ length: bots }, (_, i) => `AI ${i + 1}`);
    const setup = localCommunityGame(data, slug, { format: format as FormatId, players: [me, ...aiPlayers], aiPlayers, lens });
    saveSetup(setup);
    customApi.played(slug);
    router.push(`/play/${setup.format}/game`);
  }

  async function playInRoom() {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    savePrefs({ name: me });
    const pool = `custom:${slug}`;
    // A community NPAT deck is a list of questions: the server plays it in question style whatever is asked.
    const opts = roomFormat === "npat" ? { npatStyle: "question" } : {};
    // A draft pool plays the game and lens picked above; the server loads its things.
    const setup = game!.kind === "draft" ? roomDraftSetup(slug, format as FormatId, lens) : { format: roomFormat, pool, pools: [pool], opts };
    const r = await createRoom(setup as never, me);
    setBusy(false);
    if (!r.ok) return setMsg(r.data.error ?? "Couldn't open a room.");
    saveToken(r.data.code, r.data.token);
    router.push(`/room/${r.data.code}`);
  }

  async function rate(value: 1 | -1) {
    if (!token) return setMsg("Sign in to vote.");
    // Show the vote at once; the server's counts replace it, a failure puts the old ones back.
    const before = thumbs;
    const shown = thumbsAfter({ up: before.likes, down: before.dislikes, mine: before.mine }, value, false);
    setThumbs({ likes: shown.up, dislikes: shown.down, mine: shown.mine });
    const r = await customApi.rate(token, slug, value);
    if (!r.ok) {
      setThumbs(before);
      return setMsg(r.error);
    }
    setThumbs({ ...r.data, mine: value });
  }

  async function report(reason: string) {
    if (!token) return setMsg("Sign in to report.");
    const r = await customApi.report(token, slug, reason);
    setReporting(false);
    setMsg(r.ok ? "Thanks. We'll take a look." : r.error);
  }

  return (
    <PageShell width="md" className="space-y-6">
      <PageHeader title={game.title} subtitle={game.description || meta.blurb} icon={PenLine} back={{ href: "/community", label: "Community" }}>
        <p className="text-sm text-muted-foreground">{game.mature && <span className="mr-2 rounded-full bg-white/8 px-2 py-0.5 text-[11px] font-bold text-secondary">18+</span>}{game.featured && <span className="mr-2 rounded-full bg-primary/30 px-2 py-0.5 text-[11px] font-bold text-secondary">Community pick</span>}{meta.title} by {game.authorUsername ? <Link href={`/u/${game.authorUsername}`} className="text-secondary hover:underline">{game.author}</Link> : game.author} · {game.summary} · {game.plays} plays</p>
      </PageHeader>

      {game.status === "hidden" && (
        <p className="surface p-4 text-sm text-accent">An admin took this game down, so only you can see it. Contact us if you think that was a mistake.</p>
      )}
      {game.status !== "published" && game.status !== "hidden" && (
        <p className="surface p-4 text-sm text-amber-200">Only you can see this: it isn&apos;t published. <Link className="underline" href={`/create/${game.kind}/${slug}`}>Keep editing</Link></p>
      )}

      <Panel title="Play it">
        {game.kind === "criteria" ? (() => {
          const c = data?.content as CustomCriteria | undefined;
          const formats = c ? meta.formats.filter((f) => formatsFor(c.topic).includes(f)) : [];
          const missions = c ? criteriaMissions(c) : [];
          const go = () => c && router.push(`/play/${formats.includes(format as never) ? format : formats[0]}?pool=${c.topic}&missions=${slug}&mission=cm-${lens}`);
          return (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Missions for {catalogMeta(c?.topic ?? "")?.title ?? "a topic"}. This opens the draft setup with them added, so you can play alone, against AI or online.</p>
              <Field label="Game">
                <select className={controlCls} value={format} onChange={(e) => setFormat(e.target.value)}>
                  {formats.map((f) => <option key={f} value={f}>{formatMeta(f)?.title ?? f}</option>)}
                </select>
              </Field>
              <Field label="Mission">
                <select className={controlCls} value={lens} onChange={(e) => setLens(Number(e.target.value))}>
                  {missions.map((m, i) => <option key={m.id} value={i}>{m.title}</option>)}
                </select>
              </Field>
              <Button onClick={go} disabled={!c || !formats.length}><Play className="mr-2 inline h-4 w-4" />Set up the draft</Button>
            </div>
          );
        })() : meta.room ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{formatMeta(roomFormat as never)?.title} is played in a room, with everyone on their own phone. This opens a room with this deck chosen.</p>
            <Field label="Your name"><input className={controlCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="You" /></Field>
            <Button onClick={playInRoom} disabled={busy}><Users className="mr-2 inline h-4 w-4" />Play in a room</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {meta.formats.length > 1 && (
              <Field label="Game">
                <select className={controlCls} value={format} onChange={(e) => setFormat(e.target.value)}>
                  {meta.formats.map((f) => <option key={f} value={f}>{formatMeta(f)?.title ?? f}</option>)}
                </select>
              </Field>
            )}
            {game.kind === "draft" && data && (
              <Field label="Judged on">
                <select className={controlCls} value={lens} onChange={(e) => setLens(Number(e.target.value))}>
                  {(data.content as CustomDraft).lenses.map((l, i) => <option key={l.title} value={i}>{l.title}</option>)}
                </select>
              </Field>
            )}
            <Field label="Your name"><input className={controlCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="You" /></Field>
            <Field label="AI opponents"><Stepper value={bots} min={game.kind === "draft" ? 1 : 0} max={3} onChange={setBots} label="AI opponents" /></Field>
            <Button onClick={playHere} disabled={!data}><Play className="mr-2 inline h-4 w-4" />Play</Button>
            {game.kind === "draft" && (
              <div className="space-y-3 border-t border-white/10 pt-4">
                <p className="text-sm text-muted-foreground">Or draft it with friends in a room, everyone on their own phone. Teams are sized for whoever joins.</p>
                <Button variant="ghost" onClick={playInRoom} disabled={busy || !data}><Users className="mr-2 inline h-4 w-4" />Play in a room</Button>
              </div>
            )}
            {meta.rooms?.length ? (
              <div className="space-y-3 border-t border-white/10 pt-4">
                <p className="text-sm text-muted-foreground">Or play it in a room, with everyone on their own phone.</p>
                <Field label="Room game">
                  <select className={controlCls} value={roomFormat} onChange={(e) => setRoomFormat(e.target.value)}>
                    {meta.rooms.map((f) => <option key={f} value={f}>{formatMeta(f)?.title ?? f}</option>)}
                  </select>
                </Field>
                <Button variant="ghost" onClick={playInRoom} disabled={busy || !data}><Users className="mr-2 inline h-4 w-4" />Play in a room</Button>
              </div>
            ) : null}
          </div>
        )}
        {!data && !meta.room && <p className="mt-3 text-sm text-accent">This game has a problem and can&apos;t be played right now.</p>}
      </Panel>

      <Panel title="What's in it" hint={game.kind === "sayless" ? "The words are hidden so you can still play it." : undefined}>
        {game.kind === "sayless" ? <p className="text-sm text-muted-foreground">{game.summary}.</p> : game.kind === "criteria" && data ? (
          <ul className="space-y-3 text-sm">
            {criteriaMissions(data.content as CustomCriteria).map((m) => (
              <li key={m.id}>
                <p className="font-semibold">{m.title}</p>
                {m.blurb && <p className="text-muted-foreground">{m.blurb}</p>}
                <p className="text-xs text-muted-foreground">{Object.entries(m.weights).sort((a, b) => b[1] - a[1]).map(([k, w]) => { const l = statLabel(k, (data.content as CustomCriteria).topic); return `${l.charAt(0).toUpperCase()}${l.slice(1)} ×${w}`; }).join(" · ")}</p>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
            {lines.slice(0, 120).map((l, i) => <li key={i} className={l.startsWith("#") ? "pt-2 font-semibold" : "text-muted-foreground"}>{l.replace(/^#\s*/, "").replace(/ \| /g, " · ")}</li>)}
          </ul>
        )}
      </Panel>

      <div className="surface flex flex-wrap items-center gap-2 p-4">
        <span className="mr-auto text-sm text-muted-foreground">{user ? "What did you think?" : "Sign in to vote."}</span>
        <Button variant={thumbs.mine === 1 ? "primary" : "ghost"} onClick={() => rate(1)} aria-label="Thumbs up" aria-pressed={thumbs.mine === 1}><ThumbsUp className="mr-1 inline h-4 w-4" />{thumbs.likes}</Button>
        <Button variant={thumbs.mine === -1 ? "accent" : "ghost"} onClick={() => rate(-1)} aria-label="Thumbs down" aria-pressed={thumbs.mine === -1}><ThumbsDown className="mr-1 inline h-4 w-4" />{thumbs.dislikes}</Button>
        <Button variant="ghost" onClick={() => (token ? setReporting((x) => !x) : setMsg("Sign in to report."))} aria-label="Report"><Flag className="h-4 w-4" /></Button>
        {reporting && (
          <div className="flex w-full flex-wrap gap-2 pt-2">
            {REASONS.map(([id, label]) => <button key={id} type="button" onClick={() => report(id)} className="rounded-full border border-white/10 px-3 py-1 text-sm">{label}</button>)}
          </div>
        )}
        {msg && <p className="w-full text-sm text-muted-foreground" role="status">{msg} {msg.startsWith("Sign in") && <Link className="underline" href={`/login?next=/community/${slug}`}>Sign in</Link>}</p>}
      </div>
    </PageShell>
  );
}
