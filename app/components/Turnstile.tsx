"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window { turnstile?: TurnstileApi }
}

let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("turnstile script")); };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Cloudflare Turnstile human check for forms the API guards (sign-up, reset mail, feedback).
 * Without NEXT_PUBLIC_TURNSTILE_SITE_KEY it renders nothing and `ready` is always true, so forms work as before.
 * A token is good for one submit: call `reset()` after each attempt.
 */
export function useTurnstile() {
  // A callback ref, so a widget inside a panel that opens later still renders when its box appears.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const id = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY || !box) return;
    let gone = false;
    loadScript().then(() => {
      if (gone || !window.turnstile || id.current) return;
      id.current = window.turnstile.render(box, {
        sitekey: SITE_KEY,
        theme: "dark",
        size: "flexible",
        callback: (t: string) => setToken(t),
        "expired-callback": () => setToken(null),
        "error-callback": () => setToken(null),
      });
    }).catch(() => { /* the API decides; a blocked script just means the submit is refused with a message */ });
    return () => {
      gone = true;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
      setToken(null);
    };
  }, [box]);

  const reset = useCallback(() => {
    setToken(null);
    if (id.current && window.turnstile) window.turnstile.reset(id.current);
  }, []);

  const widget = SITE_KEY ? <div ref={setBox} className="my-3 min-h-[65px]" /> : null;
  return { widget, token, ready: !SITE_KEY || Boolean(token), reset };
}
