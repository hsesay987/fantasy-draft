// Usernames: one per account, unique ignoring case, shown wherever a player's name appears to strangers.

export const USERNAME_RULES = "Use 3 to 20 letters, numbers or underscores, starting with a letter.";
/** Names that would look like the site or its staff. No username starts with these. */
const PREFIXES = ["admin", "toppic", "moderator", "support", "system", "official"];
/** Short words: refused alone or followed by numbers or an underscore, so names like "Modric" or "hosted" still work. */
const WORDS = ["mod", "owner", "guest", "host", "staff"];

export type UsernameCheck = { ok: true; value: string; key: string } | { ok: false; error: string };

export function checkUsername(raw: unknown): UsernameCheck {
  const value = String(raw ?? "").trim();
  if (!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(value)) return { ok: false, error: USERNAME_RULES };
  const key = value.toLowerCase();
  if (PREFIXES.some((r) => key.startsWith(r)) || WORDS.some((w) => new RegExp(`^${w}[0-9_]*$`).test(key))) return { ok: false, error: "That name is reserved. Pick another." };
  return { ok: true, value, key };
}
