"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, Loader2 } from "lucide-react";
import { Button } from "../../components/ui";
import { cancelMatch, findMatch, pollMatch, saveToken } from "../onlineApi";
import type { GameSetup } from "../types";
import { track } from "../../lib/analytics";

const POLL_MS = 2500;

/**
 * Online: find strangers who want the same game. A warning comes first, because few people may be searching. Then it
 * waits, polling, until the server puts the players in a room and starts it, and sends this player there.
 */
export function MatchFinder({ setup, name, onClose }: { setup: GameSetup; name: string; onClose: () => void }) {
  const router = useRouter();
  const [step, setStep] = useState<"warn" | "search" | "gone">("warn");
  const [waiting, setWaiting] = useState<{ waiting: number; need: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ticket = useRef<string | null>(null);
  // One join request at a time, even when an effect runs twice, so a player never waits in the queue twice.
  const pending = useRef<ReturnType<typeof findMatch> | null>(null);

  // Leaving the page or closing the box gives up the place in the queue.
  useEffect(() => () => {
    if (ticket.current) void cancelMatch(ticket.current);
  }, []);

  useEffect(() => {
    if (step !== "search") return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handle = (r: Awaited<ReturnType<typeof pollMatch>>) => {
      if (!live) return;
      if (!r.ok) {
        timer = setTimeout(tick, POLL_MS * 2); // a dropped poll is fine; the place lasts 30 seconds
        return;
      }
      const d = r.data;
      if (d.status === "matched") {
        ticket.current = null;
        saveToken(d.code, d.token);
        track("match_found", { format: setup.format, pool: setup.pool });
        router.push(`/room/${d.code}`);
        return;
      }
      if (d.status === "gone") {
        ticket.current = null;
        return setStep("gone");
      }
      if (d.status === "waiting") setWaiting({ waiting: d.waiting, need: d.need });
      timer = setTimeout(tick, POLL_MS);
    };
    const tick = () => {
      if (ticket.current) void pollMatch(ticket.current).then(handle);
    };
    if (!ticket.current) {
      pending.current ??= findMatch(setup, name);
      void pending.current.then((r) => {
        if (!live) return;
        pending.current = null;
        if (!r.ok) {
          setError(r.data.error ?? "Couldn't start searching");
          return setStep("warn");
        }
        ticket.current = r.data.ticket;
        track("match_search", { format: setup.format, pool: setup.pool });
        handle(r);
      });
    } else tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [step, setup, name, router]);

  const close = () => {
    if (ticket.current) void cancelMatch(ticket.current);
    ticket.current = null;
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="match-title">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-card p-6 shadow-2xl">
        <h2 id="match-title" className="flex items-center gap-2 text-2xl"><Globe className="h-6 w-6 text-secondary" aria-hidden /> Online</h2>
        {step === "warn" && (
          <>
            <p className="text-muted-foreground">Online finds someone new to play this game with you. It&apos;s new, and few people may be searching right now, so it can take a while or find no one.</p>
            <p className="text-sm text-muted-foreground">Keep this page open while you wait. For a sure game, open a room and share the code with friends.</p>
            {error && <p role="alert" className="text-sm text-accent">{error}</p>}
            <div className="flex gap-2">
              <Button variant="accent" className="flex-1" onClick={() => { setError(null); setStep("search"); }}>Start looking</Button>
              <Button variant="ghost" onClick={close}>Cancel</Button>
            </div>
          </>
        )}
        {step === "search" && (
          <>
            <p className="flex items-center gap-2 text-lg font-semibold"><Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Looking for a player…</p>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {waiting ? `${waiting.waiting} of ${waiting.need} players here for this game. The game starts when there are ${waiting.need}.` : "Joining the queue…"}
            </p>
            <Button variant="ghost" className="w-full" onClick={close}>Cancel</Button>
          </>
        )}
        {step === "gone" && (
          <>
            <p className="text-muted-foreground">The search stopped. Your place may have timed out, or the game couldn&apos;t start.</p>
            <div className="flex gap-2">
              <Button variant="accent" className="flex-1" onClick={() => setStep("search")}>Search again</Button>
              <Button variant="ghost" onClick={close}>Close</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
