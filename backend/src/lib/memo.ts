// Keeps one in-memory copy of a slow read for maxAgeMs. Callers that arrive
// while a load runs share it; a failed load is forgotten so the next call retries.
export function memoFor<T>(load: () => Promise<T>, maxAgeMs: number, now = () => Date.now()) {
  let at = -Infinity;
  let value: Promise<T> | null = null;
  return (): Promise<T> => {
    if (value && now() - at < maxAgeMs) return value;
    at = now();
    const p = load();
    value = p;
    p.catch(() => { if (value === p) value = null; });
    return p;
  };
}
