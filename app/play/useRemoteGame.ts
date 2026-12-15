"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { applyAction, poolFor, type Action } from "../topicDraft/core";
import { API_URL, endGame, getRoom, handHost, kickPlayer, loadToken, sendAction, type RoomSnapshot } from "./onlineApi";
import type { GameCtl, HostTools, MoveResult } from "./useGame";
import { trackAction } from "./trackAction";
import { PARTY_FORMATS } from "./types";

/** Live view of an online room: polls + socket pushes, with optimistic local moves. */
export function useRemoteRoom(code: string) {
  const [snap, setSnap] = useState<RoomSnapshot | null>(null);
  const [missing, setMissing] = useState(false);
  const [offset, setOffset] = useState(0);
  const token = useRef<string | null>(null);
  const latest = useRef(0);
  const snapRef = useRef<RoomSnapshot | null>(null);
  snapRef.current = snap;

  const accept = useCallback((s: RoomSnapshot) => {
    if (s.version < latest.current) return; // stale response
    latest.current = s.version;
    setOffset(s.serverNow - Date.now());
    setSnap(s);
  }, []);

  const refresh = useCallback(async () => {
    token.current = loadToken(code);
    const r = await getRoom(code, token.current);
    if (r.status === 404) return setMissing(true);
    if (r.ok) accept(r.data as RoomSnapshot);
  }, [code, accept]);

  useEffect(() => {
    void refresh();
    const poll = setInterval(refresh, 2000);
    let sock: Socket | null = null;
    try {
      sock = io(API_URL, { transports: ["websocket", "polling"] });
      sock.on("connect", () => sock?.emit("playroom:join", code));
      sock.on("playroom:update", () => void refresh());
    } catch {
      /* polling still works */
    }
    return () => {
      clearInterval(poll);
      sock?.disconnect();
    };
  }, [code, refresh]);

  const dispatchRemote = useCallback(
    (a: Action): Promise<MoveResult> => {
      const tk = token.current ?? loadToken(code);
      if (!tk) return Promise.resolve({ ok: false, error: "Not in this room" });
      if (snapRef.current?.setup) trackAction(snapRef.current.setup, a, true);
      // Optimistic: apply locally right away, then take the server's answer. Party games hide secrets from each
      // seat, so a local guess could be scored against a blank; those wait for the server.
      setSnap((cur) => (cur?.state && cur.setup && !PARTY_FORMATS.has(cur.setup.format) ? { ...cur, state: applyAction(cur.setup, cur.state, a, Date.now() + offset) } : cur));
      return sendAction(code, tk, a).then((r) => {
        const s = (r.data as { snapshot?: RoomSnapshot }).snapshot;
        if (s) {
          accept(s);
        } else void refresh();
        const data = r.data as { error?: string; suggest?: unknown } | undefined;
        return { ok: r.ok, error: data?.error, ...(typeof data?.suggest === "string" ? { suggest: data.suggest } : {}) };
      });
    },
    [code, offset, accept, refresh]
  );

  return { snap, missing, offset, refresh, dispatchRemote, setToken: (t: string) => (token.current = t) };
}

export function useRemoteCtl(snap: RoomSnapshot & { setup: NonNullable<RoomSnapshot["setup"]> }, offset: number, dispatch: (a: Action) => void | Promise<MoveResult>, leave?: () => void, room?: { code: string; token: string; refresh: () => void }): GameCtl {
  const pool = useMemo(() => poolFor(snap.setup), [snap.setup]);
  const map = useMemo(() => new Map(pool.map((i) => [i.id, i])), [pool]);
  // Out of this game (elimination mode): the seat watches, like a late joiner, and nobody waits on it.
  const out = snap.out ?? [];
  const meOut = !!snap.me && out.some((o) => o.name === snap.me);
  const amHost = snap.seats.some((s) => s.host && s.name === snap.me);
  return {
    state: snap.state!,
    dispatch,
    me: meOut ? null : snap.me,
    seat: snap.me,
    out,
    online: true,
    filmable: snap.filmable === true,
    finish: () => {},
    offset,
    turnStartedAt: snap.turnStartedAt,
    pool,
    byId: (id) => map.get(id),
    controls: (p) => !!p && p === snap.me,
    isAi: () => false,
    host: snap.seats.find((s) => s.host)?.name ?? null,
    gone: [...snap.seats.filter((s) => s.left).map((s) => s.name), ...out.map((o) => o.name)],
    leave,
    paused: !!snap.paused,
    setPaused: amHost ? (on) => void dispatch({ type: on ? "pause" : "resume" } as unknown as Action) : undefined,
    hostTools: amHost && room ? hostTools(snap, room) : undefined,
  };
}

/** The host's pause-menu tools: each call refreshes the room and resolves to the server's error, or null. */
function hostTools(snap: RoomSnapshot, room: { code: string; token: string; refresh: () => void }): HostTools {
  const run = async (p: Promise<{ ok: boolean; data: { error?: string } }>) => {
    const r = await p;
    room.refresh();
    return r.ok ? null : r.data.error ?? "That didn't work";
  };
  return {
    seats: snap.seats.filter((s) => !s.left).map((s) => ({ name: s.name, host: s.host, screen: s.screen })),
    kick: (name) => run(kickPlayer(room.code, room.token, name)),
    makeHost: (name) => run(handHost(room.code, room.token, name)),
    endGame: () => run(endGame(room.code, room.token)),
  };
}
