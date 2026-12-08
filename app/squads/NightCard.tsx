"use client";

// One planned game night: when it next happens in your time, who's coming, its calendar file, and its room.
import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button, Chip } from "../components/ui";
import { gameName } from "../lib/gameName";
import type { Answer, Night } from "../lib/groupsApi";
import { REPEAT_LABEL, nightIcs } from "../topicDraft/gameNights";

const ANSWERS: { id: Answer; label: string }[] = [{ id: "yes", label: "Going" }, { id: "maybe", label: "Maybe" }, { id: "no", label: "Can't make it" }];
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Saves the night as a calendar file, so phones remind people. */
function download(night: Night, squad: string, url: string) {
  const blob = new Blob([nightIcs(night, squad, url)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${night.title.replace(/[^\w -]+/g, "").trim() || "game-night"}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function NightCard({ night, squad, url, onAnswer, onOpenRoom, onEdit, onCancel }: {
  night: Night; squad: string; url: string;
  onAnswer: (a: Answer) => void; onOpenRoom: () => Promise<string | null>; onEdit: () => void; onCancel: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const g = night.going;
  const open = async () => {
    setBusy(true);
    setError(await onOpenRoom());
    setBusy(false);
  };

  return (
    <article className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-lg">{night.title}</h3>
          <p className="text-secondary">{when(night.next)}</p>
          <p className="text-sm text-muted-foreground">{REPEAT_LABEL[night.repeat]} · hosted by {night.host.me ? "you" : night.host.name}</p>
        </div>
        <button type="button" onClick={() => download(night, squad, url)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/5 px-3 text-sm hover:bg-white/10">
          <CalendarPlus className="h-4 w-4" aria-hidden /> Add to calendar
        </button>
      </div>
      {night.deck && (
        <p className="text-sm">Prepared: <b className="break-words">{night.deck.title}</b> <span className="text-muted-foreground">· {gameName(night.deck.format)}{night.deck.unpublished ? " · only the host can start it" : ""}</span></p>
      )}
      {night.note && <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{night.note}</p>}

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Are you coming?">
          {ANSWERS.map((a) => <Chip key={a.id} selected={g.mine === a.id} onClick={() => onAnswer(a.id)}>{a.label}</Chip>)}
        </div>
        <p className="text-sm text-muted-foreground">
          {g.yes.length ? `Going: ${g.yes.join(", ")}` : "Nobody's said yes yet."}
          {g.maybe.length ? ` · Maybe: ${g.maybe.join(", ")}` : ""}
          {g.no.length ? ` · Can't: ${g.no.join(", ")}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {night.room ? (
          <a href={`/room/${night.room}`} className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-black">Join the room ({night.room})</a>
        ) : night.roomTime ? (
          <Button variant="accent" onClick={open} disabled={busy} className="min-h-11 rounded-xl px-5 font-semibold disabled:opacity-50">{busy ? "Opening…" : "Open the room"}</Button>
        ) : (
          <span className="text-sm text-muted-foreground">The room opens an hour before.</span>
        )}
        {night.canEdit && !confirm && (
          <>
            <Button variant="ghost" onClick={onEdit} className="min-h-11 rounded-xl px-4 text-sm">Change</Button>
            <Button variant="ghost" onClick={() => setConfirm(true)} className="min-h-11 rounded-xl px-4 text-sm">Cancel night</Button>
          </>
        )}
        {confirm && (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {night.repeat === "none" ? "Cancel this night?" : "Cancel every one of these nights?"}
            <Button variant="accent" onClick={onCancel} className="min-h-11 rounded-xl px-4">Yes, cancel</Button>
            <Button variant="ghost" onClick={() => setConfirm(false)} className="min-h-11 rounded-xl px-4">Keep it</Button>
          </span>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
    </article>
  );
}
