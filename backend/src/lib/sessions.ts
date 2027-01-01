// When each account's sign-ins start to count, kept in memory like bans.ts: a password change ends every older sign-in.
// Entries are only added or moved later, so a reload that started before a change can't bring an old sign-in back.
export const TOKEN_DAYS = 7;
const from = new Map<string, number>();

export function endSessionsBefore(userId: string, at: Date) {
  from.set(userId, Math.max(from.get(userId) ?? 0, at.getTime()));
}

/** `iat` is when the token was made, in whole seconds. */
export const sessionEnded = (userId: string, iat: number | undefined) => (iat ?? 0) * 1000 < (from.get(userId) ?? 0);

/** Now, cut to the whole second like a token's own time, so the token made right after a change still works. */
export const sessionCut = (now = Date.now()) => new Date(Math.floor(now / 1000) * 1000);
