"use client";

import { useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import { pollDelay } from "./livePoll";

// Polls `poll` as a fallback for socket pushes: every fastMs while the socket is
// down, every slowMs while it is up, never while the tab is hidden. It also polls
// at once when the socket reconnects or the tab comes back, to catch up.
export function useLivePoll(
  poll: () => unknown,
  socket: Socket | null,
  { fastMs, slowMs = 30_000, enabled = true }: { fastMs: number; slowMs?: number; enabled?: boolean }
) {
  const pollRef = useRef(poll);
  useEffect(() => {
    pollRef.current = poll;
  });

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const run = () => Promise.resolve().then(() => pollRef.current()).catch(() => {});
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (stopped) return;
      const ms = pollDelay({ connected: !!socket?.connected, hidden: document.hidden }, fastMs, slowMs);
      if (ms == null) return;
      timer = setTimeout(() => void run().finally(schedule), ms);
    };
    const catchUp = () => {
      void run();
      schedule();
    };
    const onVisibility = () => (document.hidden ? schedule() : catchUp());
    socket?.on("connect", catchUp);
    socket?.on("disconnect", schedule);
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      socket?.off("connect", catchUp);
      socket?.off("disconnect", schedule);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [socket, fastMs, slowMs, enabled]);
}
