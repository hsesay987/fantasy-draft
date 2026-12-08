// Public profiles at /u/<username>: what other players may see of an account. Never the email, real name, user id or
// admin status, and nothing for a banned account.
import { checkUsername } from "../shared/topicDraft/username";
import { totals, type GameTotals, type StatRow } from "./gameStats.service";

export type ProfileUser = { id: string; username: string | null; avatar: unknown; createdAt: Date; bannedAt: Date | null };
export type ProfileCreation = { slug: string; kind: string; title: string; plays: number; likes: number; mature: boolean };
export type ProfileStore = {
  userByKey(key: string): Promise<ProfileUser | null>;
  stats(userId: string): Promise<StatRow[]>;
  /** Published, public creations, most played first. */
  creations(userId: string): Promise<ProfileCreation[]>;
};
export type Profile = { username: string; avatar: unknown; joined: string; played: number; wins: number; games: GameTotals[]; creations: ProfileCreation[] };

const MAX_GAMES = 8;

export async function profileOf(store: ProfileStore, raw: string): Promise<Profile | null> {
  const c = checkUsername(raw);
  if (!c.ok) return null;
  const u = await store.userByKey(c.key);
  if (!u || u.bannedAt || !u.username) return null;
  const [rows, creations] = await Promise.all([store.stats(u.id), store.creations(u.id)]);
  const games = totals(rows);
  return {
    username: u.username, avatar: u.avatar ?? null, joined: u.createdAt.toISOString().slice(0, 7),
    played: rows.length, wins: rows.filter((r) => r.result === "win").length, games: games.slice(0, MAX_GAMES), creations,
  };
}
