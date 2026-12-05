"use client";

// Mature (18+) community work: hidden from listings until the viewer says they are an adult, once, on this device.
import Link from "next/link";
import { useCallback, useState, useSyncExternalStore } from "react";

const KEY = "toppic:showMature";
const CHANGED = "toppic:showMature";

const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGED, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(CHANGED, cb); };
};

/** Whether this viewer asked to see mature work, saved on this device. Off on the server, so 18+ work never flashes. */
export function useShowMature(): [boolean, (on: boolean) => void] {
  const saved = useSyncExternalStore(subscribe, read, () => false);
  // Private mode can't save: the choice then lasts for this page only.
  const [unsaved, setUnsaved] = useState<boolean | null>(null);
  const set = useCallback((v: boolean) => {
    try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); setUnsaved(null); } catch { setUnsaved(v); }
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [unsaved ?? saved, set];
}

const AGE = "Mature games can have swearing, crude or sexual jokes and other adult themes. Are you 18 or older?";

/** "Show 18+" switch for a listing. Turning it on asks the age question first, in the page. */
export function MatureToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div role="group" aria-label="Show mature games" className="surface flex flex-wrap items-center gap-3 p-3 text-sm">
        <span className="min-w-0 flex-1">{AGE}</span>
        <span className="flex gap-2">
          <button type="button" onClick={() => { onChange(true); setAsking(false); }} className="min-h-11 rounded-xl bg-primary px-4 font-semibold text-white">I&apos;m 18 or older</button>
          <button type="button" onClick={() => setAsking(false)} className="min-h-11 rounded-xl border border-white/10 px-4 font-semibold">Cancel</button>
        </span>
      </div>
    );
  }
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => (on ? onChange(false) : setAsking(true))}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold ${on ? "border-secondary bg-primary/30" : "border-white/10 bg-white/5 text-muted-foreground"}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${on ? "bg-secondary" : "bg-white/20"}`} aria-hidden />
      Show 18+
    </button>
  );
}

/** A mature game's or list's page, before the viewer has said they are an adult. */
export function MatureGate({ onShow, back }: { onShow: () => void; back: { href: string; label: string } }) {
  return (
    <div className="surface mx-auto max-w-md space-y-4 p-6 text-center">
      <span className="inline-block rounded-full bg-white/8 px-3 py-1 text-sm font-bold text-secondary">18+</span>
      <p>{AGE}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onShow} className="min-h-11 rounded-xl bg-primary px-4 font-semibold text-white">I&apos;m 18 or older</button>
        <Link href={back.href} className="inline-flex min-h-11 items-center rounded-xl border border-white/10 px-4 font-semibold">{back.label}</Link>
      </div>
    </div>
  );
}

/** The author's own "this is for grown-ups" tick in an editor. */
export function MatureTick({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-primary,#7c3aed)]" />
      <span><span className="font-semibold">Mature (18+)</span><span className="block text-muted-foreground">Swearing, crude or sexual jokes. Only players who turn on 18+ will see it in the listings. Our filter may add this label for you.</span></span>
    </label>
  );
}
