"use client";

// The lobby's way to play a community deck: your own (published or not, for a game night you prepared), the most played
// ones of the right kind, or a pasted link or code.
import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { controlCls } from "../components/ui";
import { customApi, type GameCard } from "../lib/communityApi";
import { customKind } from "../topicDraft/custom";
import { useShowMature } from "../community/mature";
import { deckKindFor, deckOption, slugFromInput } from "./communityPicks";
import { popularity } from "../community/popularity";
import type { TopicOption } from "./topicOptions";
import type { FormatId } from "./types";

/** `onFound` gets the deck as a deck-list option; the setup selects it. Shows nothing for games without community decks. */
export function FindDeck({ format, onFound }: { format: FormatId; onFound: (o: TopicOption) => void }) {
  const kind = deckKindFor(format);
  const [mature] = useShowMature();
  const [open, setOpen] = useState(false);
  const [popular, setPopular] = useState<GameCard[] | null>(null);
  const [mine, setMine] = useState<GameCard[] | null>(null);
  const { token } = useAuth();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  if (!kind) return null;
  const what = customKind(kind)?.title ?? "deck";

  async function show() {
    setOpen(true);
    if (popular) return;
    const [r, m] = await Promise.all([
      customApi.browse({ kind: kind ?? undefined, sort: "popular", ...(mature ? { mature: "1" as const } : {}) }),
      token ? customApi.mine(token) : Promise.resolve(null),
    ]);
    setPopular(r.ok ? r.data.games.slice(0, 6) : []);
    setMine(m && m.ok ? m.data.games.filter((g) => g.kind === kind && (g.status === "draft" || g.status === "published")) : []);
  }
  const yours = (g: GameCard) => (g.status === "draft" ? { ...deckOption(g), blurb: "Your deck · not published, private rooms only" } : deckOption(g));

  async function find(e: React.FormEvent) {
    e.preventDefault();
    const slug = slugFromInput(code);
    if (!slug) return setMsg("Paste a community link or its 8-letter code.");
    const r = await customApi.open(slug, token);
    const own = r.ok && r.data.game.mine && r.data.game.status === "draft";
    if (!r.ok || (r.data.game.status !== "published" && !own)) return setMsg("That deck isn't published.");
    if (r.data.game.kind !== kind) return setMsg(`That's a ${customKind(r.data.game.kind)?.title ?? "different game"}. This game needs a ${what}.`);
    setMsg(null);
    setCode("");
    onFound(own ? yours(r.data.game) : deckOption(r.data.game));
  }

  if (!open) return <button type="button" onClick={show} className="text-sm text-secondary underline">Play a community {what.toLowerCase()}</button>;
  return (
    <div className="space-y-3 rounded-xl border border-white/10 p-3">
      <p className="text-sm font-semibold">Play a community {what.toLowerCase()}</p>
      {mine && mine.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Your {what.toLowerCase()}s. One you haven&apos;t published plays only in a private room.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {mine.map((g) => (
              <button key={g.slug} type="button" onClick={() => onFound(yours(g))} className="min-h-11 rounded-xl border border-secondary/40 bg-white/5 p-3 text-left hover:bg-white/10">
                <b className="block break-words">{g.title}</b><span className="text-sm text-muted-foreground">{g.status === "draft" ? "Not published" : `${g.plays} plays`}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {popular == null ? <p className="text-sm text-muted-foreground">Loading…</p> : popular.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {popular.map((g) => (
            <button key={g.slug} type="button" onClick={() => onFound(deckOption(g))} className="min-h-11 rounded-xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/10">
              <b className="block break-words">{g.title}</b><span className="text-sm text-muted-foreground">by {g.author} · {popularity(g)}</span>
            </button>
          ))}
        </div>
      )}
      <form onSubmit={find} className="flex flex-wrap gap-2">
        <input className={`${controlCls} min-w-0 flex-1`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste a link or code" aria-label="Community deck link or code" />
        <button type="submit" className="min-h-11 rounded-xl bg-white/10 px-4 text-sm font-semibold">Use it</button>
      </form>
      {msg && <p role="alert" className="text-sm text-accent">{msg}</p>}
      <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted-foreground underline">Close</button>
    </div>
  );
}
