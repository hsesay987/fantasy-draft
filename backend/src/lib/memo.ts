// Keeps one in-memory copy of a slow read for maxAgeMs. Callers that arrive
// while a load runs share it; a failed load is forgotten so the next call retries.
export function memoFor<T>(load: () => Promise<T>, maxAgeMs: number, now = () => Date.now()) {
  let at = -Infinity;
  let value: Promise<T> | null = null;
  const get = (): Promise<T> => {
    if (value && now() - at < maxAgeMs) return value;
    at = now();
    const p = load();
    value = p;
    p.catch(() => { if (value === p) value = null; });
    return p;
  };
  // Drop the copy after a write, so the next call reads fresh.
  return Object.assign(get, { clear: () => { value = null; } });
}

// One memoFor-style copy per key, for reads that depend on a few query values.
// Holds at most `max` keys (the oldest goes first); clear(key) or clear() drops copies after a write.
export function memoByKey<T>(load: (key: string) => Promise<T>, maxAgeMs: number, opts: { max?: number; now?: () => number } = {}) {
  const max = opts.max ?? 100;
  const now = opts.now ?? (() => Date.now());
  const copies = new Map<string, { at: number; value: Promise<T> }>();
  const get = (key: string): Promise<T> => {
    const hit = copies.get(key);
    if (hit && now() - hit.at < maxAgeMs) return hit.value;
    copies.delete(key);
    const value = load(key);
    copies.set(key, { at: now(), value });
    while (copies.size > max) copies.delete(copies.keys().next().value as string);
    value.catch(() => { if (copies.get(key)?.value === value) copies.delete(key); });
    return value;
  };
  return Object.assign(get, { clear: (key?: string) => (key === undefined ? copies.clear() : void copies.delete(key)) });
}
