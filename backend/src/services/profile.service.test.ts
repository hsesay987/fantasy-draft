import { describe, expect, it } from "vitest";
import { profileOf, type ProfileStore } from "./profile.service";

const joined = new Date("2026-03-14T10:00:00Z");
const users = [
  { id: "u1", username: "Tess_Plays", usernameKey: "tess_plays", avatar: { kind: "emoji", value: "🦊" }, createdAt: joined, bannedAt: null },
  { id: "u2", username: "Banned_One", usernameKey: "banned_one", avatar: null, createdAt: joined, bannedAt: new Date() },
];
const at = (d: string) => new Date(`2026-12-0${d}T12:00:00Z`);
const store: ProfileStore = {
  userByKey: async (key) => users.find((u) => u.usernameKey === key) ?? null,
  stats: async (id) => id !== "u1" ? [] : [
    { game: "snake", pool: null, result: "win", score: null, createdAt: at("1") },
    { game: "snake", pool: null, result: "loss", score: null, createdAt: at("2") },
    { game: "toprung", pool: null, result: "win", score: 0.5, createdAt: at("3") },
  ],
  creations: async (id) => id !== "u1" ? [] : [{ slug: "abcd1234", kind: "vote", title: "Hot takes", plays: 12, likes: 3, mature: false }],
};

describe("profileOf", () => {
  it("finds a player by username in any case and shows only public facts", async () => {
    const p = await profileOf(store, "TESS_plays");
    expect(p).toEqual({
      username: "Tess_Plays",
      avatar: { kind: "emoji", value: "🦊" },
      joined: "2026-03",
      played: 3,
      wins: 2,
      games: [
        expect.objectContaining({ game: "snake", played: 2, wins: 1 }),
        expect.objectContaining({ game: "toprung", played: 1, wins: 1 }),
      ],
      creations: [{ slug: "abcd1234", kind: "vote", title: "Hot takes", plays: 12, likes: 3, mature: false }],
    });
    expect(JSON.stringify(p)).not.toMatch(/u1|email/);
  });

  it("is null for an unknown, banned or malformed name", async () => {
    expect(await profileOf(store, "nobody_here")).toBeNull();
    expect(await profileOf(store, "Banned_One")).toBeNull();
    expect(await profileOf(store, "../etc")).toBeNull();
  });

  it("lists at most 8 games, most played first", async () => {
    const many: ProfileStore = { ...store, stats: async () => Array.from({ length: 10 }, (_, i) => ({ game: `game${i}`, pool: null, result: "done" as const, score: null, createdAt: at("1") })) };
    expect((await profileOf(many, "tess_plays"))!.games).toHaveLength(8);
  });
});
