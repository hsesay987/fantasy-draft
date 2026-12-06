// Banned accounts, kept in memory so every signed-in request can be checked without a database call.
// This server updates it at once when an admin bans someone; every server reloads it each minute.
const banned = new Set<string>();

export const isBanned = (userId: string | undefined) => !!userId && banned.has(userId);
export function markBanned(userId: string, on: boolean) {
  if (on) banned.add(userId);
  else banned.delete(userId);
}
export function setBanned(ids: string[]) {
  banned.clear();
  for (const id of ids) banned.add(id);
}

/** Load the banned list now and every minute. */
export function startBanRefresh(load: () => Promise<string[]>, everyMs = 60_000) {
  const run = () => load().then(setBanned).catch((e) => console.error("Ban list load failed", e));
  run();
  const t = setInterval(run, everyMs);
  t.unref?.();
  return t;
}
