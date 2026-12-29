"use client";

import { useEffect, useRef, useState } from "react";
import type { useSound } from "../../components/SoundProvider";
import type { GameCtl } from "../useGame";
import { makeSaver, type Saver } from "./npatSaver";
import { timeUp } from "./toprungBoard";

export const NOT_SENT = "Not saved, try again";

/** The server clock, read every 250 ms from the latest offset (at once when the offset changes) */
export function useServerNow(offset: number): number {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const tick = () => setNow(Date.now() + offset);
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 250);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [offset]);
  return now;
}

/**
 * A player's one typed answer: saved a moment after typing stops (each save replaces the last), sent the moment the
 * clock runs out (the server takes it half a second past the deadline), and locked in with `lockIn`. The clock is the
 * server's: it re-arms when the offset is corrected, and neither closes the box nor sends anything while paused.
 */
export function useTypedAnswer({ initial, me, deadline, offset, paused = false, locked, dispatch, play }: {
  initial: string; me: string; deadline: number; offset: number; paused?: boolean; locked: boolean;
  dispatch: GameCtl["dispatch"]; play: ReturnType<typeof useSound>["play"];
}) {
  const [text, setText] = useState(initial);
  const textRef = useRef(text);
  const sent = useRef(text);
  const inflight = useRef<Promise<boolean> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);
  const now = useServerNow(offset);
  const expired = timeUp(deadline, now, paused);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  const send = (): Promise<boolean> | null => {
    const t = textRef.current;
    if (t === sent.current) return inflight.current;
    const before = sent.current;
    sent.current = t;
    const p: Promise<boolean> = Promise.resolve(dispatch({ type: "answer", by: me, text: t })).then((r) => {
      if (inflight.current === p) inflight.current = null;
      if (r && !r.ok) {
        if (sent.current === t) sent.current = before;
        setError(r.error && r.error !== "Not allowed right now" ? r.error : NOT_SENT);
        return false;
      }
      setError(null);
      return true;
    });
    inflight.current = p;
    return p;
  };
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });
  const saver = useRef<Saver | null>(null);
  useEffect(() => {
    const sv = makeSaver(1, () => sendRef.current());
    saver.current = sv;
    return () => { sv.stop(); saver.current = null; };
  }, []);

  // The last typing goes when the clock runs out.
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => { void saver.current?.flush(); }, Math.max(0, deadline - (Date.now() + offset)));
    return () => clearTimeout(t);
  }, [deadline, offset, paused]);

  const lockIn = async () => {
    if (locked || locking || expired) return;
    setLocking(true);
    play("click");
    try {
      if (!(await (saver.current?.flush() ?? true))) return;
      const r = await dispatch({ type: "lock", by: me });
      if (r && !r.ok) setError(NOT_SENT);
    } finally { setLocking(false); }
  };

  const open = !locked && !expired;
  return {
    text, error, expired, open, now,
    form: { onSubmit: (e: React.FormEvent) => { e.preventDefault(); void lockIn(); }, autoComplete: "off" },
    field: {
      ref: input, value: text, disabled: !open, autoComplete: "off", autoCorrect: "off", spellCheck: false, enterKeyHint: "done" as const,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => { textRef.current = e.target.value; setText(e.target.value); saver.current?.changed(0); },
    },
    lock: { type: "submit" as const, variant: "gold" as const, disabled: !open || locking },
  };
}
