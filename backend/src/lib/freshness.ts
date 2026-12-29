// In-memory copies of small tables (banned accounts, approved stat changes), reloaded only when a request needs them.
// A timer would query the database every minute around the clock, which keeps Neon awake all month and uses up its
// compute quota. Reloading on demand sends no queries while nobody is playing, so the database can sleep.

/**
 * Returns a function that reloads with `load` when its copy is older than `maxAgeMs`, and otherwise does nothing.
 * One load runs at a time. A failed load is logged and tried again after `maxAgeMs`; the returned promise never rejects.
 */
export function refresher(load: () => Promise<void>, maxAgeMs: number, now = () => Date.now(), onError: (e: unknown) => void = (e) => console.error("Reload failed", e)) {
  let at = -Infinity;
  let running: Promise<void> | null = null;
  return (): Promise<void> => {
    if (running) return running;
    if (now() - at < maxAgeMs) return Promise.resolve();
    at = now();
    running = load().catch(onError).finally(() => { running = null; });
    return running;
  };
}
