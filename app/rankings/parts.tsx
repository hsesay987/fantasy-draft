"use client";

import Link from "next/link";
import { ListOrdered } from "lucide-react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { TopicIcon } from "../components/icons/TopicIcon";
import { formatMeta } from "../play/formats";
import type { ListCard } from "../lib/communityApi";

/** The picture beside an entry: a game's icon, a topic's icon, a thing's picture, or initials for typed entries. */
export function EntryPicture({ listKind, entryKey, name, imageQuery, size = 44 }: { listKind: string; entryKey: string; name: string; imageQuery: string | null; size?: number }) {
  const box = "grid shrink-0 place-items-center rounded-xl bg-white/5";
  if (listKind === "games") {
    const Icon = formatMeta(entryKey)?.icon ?? ListOrdered;
    return <span className={box} style={{ width: size, height: size }} aria-hidden><Icon className="h-5 w-5" /></span>;
  }
  if (listKind === "topics") return <span className={box} style={{ width: size, height: size }} aria-hidden><TopicIcon id={entryKey} /></span>;
  return <CharacterAvatar name={name} query={imageQuery ?? undefined} size={size} />;
}

/** A ranking on the hub or in a list of lists. */
export function ListTile({ l }: { l: ListCard }) {
  return (
    <Link href={`/rankings/${l.slug}`} className="surface flex min-w-0 items-center gap-3 p-4 transition hover:border-white/20">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5" aria-hidden>
        {l.topicId ? <TopicIcon id={l.topicId} /> : <ListOrdered className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2"><span className="truncate font-semibold">{l.title}</span>{l.mature && <span className="shrink-0 rounded-full bg-white/8 px-2 py-0.5 text-[11px] font-bold text-secondary">18+</span>}</span>
        <span className="block truncate text-xs text-muted-foreground">{l.kind === "player" ? `by ${l.author} · ` : ""}{l.entries} entries · {l.votes} {l.votes === 1 ? "vote" : "votes"}</span>
      </span>
    </Link>
  );
}
