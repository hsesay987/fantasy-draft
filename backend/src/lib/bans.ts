// Banned accounts, kept in memory so every signed-in request can be checked without a database call.
// This server updates it at once when an admin bans someone; every server reloads it when requests come in, at most each minute (see server.ts).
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
