import { describe, expect, it } from "vitest";
import { buildBoard, gameAndTopic, lastWeek, type BoardStat } from "./squadBoard";

const NOW = Date.parse("2026-12-08T18:00:00Z");
const members = [{ userId: "a", name: "Ann" }, { userId: "b", name: "Bob" }, { userId: "c", name: "Cy" }];
const ago = (days: number) => new Date(NOW - days * 86_400_000);
const stat = (userId: string, game: string, result: string, over: Partial<BoardStat> = {}): BoardStat => ({ userId, game, pool: null, result, score: null, createdAt: ago(1), ...over });

describe("squad boards", () => {
  it("splits Pinpoint and Common Thread topics out of the game id, and leaves dailies to their own board", () => {
    expect(gameAndTopic("pinpoint:films", null)).toEqual({ game: "pinpoint", pool: "films" });
    expect(gameAndTopic("chain:nba", null)).toEqual({ game: "chain", pool: "nba" });
    expect(gameAndTopic("snake", "nba")).toEqual({ game: "snake", pool: "nba" });
    expect(gameAndTopic("daily:summit", null)).toBeNull();
  });

  it("ranks a game by wins, then average score, then games played, and ties share a rank", () => {
    const stats = [
      stat("a", "vote", "win"), stat("a", "vote", "loss"),
      stat("b", "vote", "win"), stat("b", "vote", "loss"),
      stat("c", "vote", "loss"), stat("c", "vote", "loss"), stat("c", "vote", "loss"),
      stat("x", "vote", "win"), // not in the squad
    ];
    const b = buildBoard(members, "c", stats, [], "all", NOW);
    expect(b.games).toHaveLength(1);
    expect(b.games[0]!.rows.map((r) => [r.rank, r.name, r.wins, r.played, r.me])).toEqual([[1, "Ann", 1, 2, false], [1, "Bob", 1, 2, false], [3, "Cy", 0, 3, true]]);
    expect(b.mine).toEqual([{ game: "vote", rank: 3, of: 3 }]);
  });

  it("ranks each topic inside a game, and score games by average", () => {
    const stats = [
      stat("a", "snake", "done", { pool: "nba", score: 0.9 }), stat("a", "snake", "done", { pool: "nba", score: 0.7 }),
      stat("b", "snake", "done", { pool: "nba", score: 0.85 }),
      stat("b", "snake", "done", { pool: "villains", score: 0.6 }),
      stat("c", "pinpoint:films", "win", { score: 0.5 }),
    ];
    const b = buildBoard(members, "a", stats, [], "all", NOW);
    const snake = b.games.find((g) => g.game === "snake")!;
    // Over the whole game Ann averages 80 and Bob 73 (85 and 60); in NBA alone Bob's 85 beats Ann's 80.
    expect(snake.rows.map((r) => [r.rank, r.name, r.avg, r.best])).toEqual([[1, "Ann", 80, 90], [2, "Bob", 73, 85]]);
    expect(snake.topics.map((t) => [t.pool, t.rows.map((r) => r.name)])).toEqual([["nba", ["Bob", "Ann"]], ["villains", ["Bob"]]]);
    expect(b.games.find((g) => g.game === "pinpoint")!.topics[0]!.pool).toBe("films");
  });

  it("counts only games in the period", () => {
    const stats = [stat("a", "vote", "win", { createdAt: ago(10) }), stat("b", "vote", "win", { createdAt: ago(2) })];
    expect(buildBoard(members, "a", stats, [], "week", NOW).games[0]!.rows.map((r) => r.name)).toEqual(["Bob"]);
    expect(buildBoard(members, "a", stats, [], "month", NOW).games[0]!.rows.map((r) => r.name)).toEqual(["Ann", "Bob"]);
  });

  it("ranks today's dailies and adds up the week", () => {
    const [today, yesterday] = lastWeek(NOW);
    expect(today).toBe("2026-12-08");
    const dailies = [
      { userId: "a", game: "summit", day: today!, score: 0.8 }, { userId: "b", game: "summit", day: today!, score: 1 },
      { userId: "a", game: "hotair", day: today!, score: 0.5 },
      { userId: "a", game: "summit", day: yesterday!, score: 1 },
      { userId: "c", game: "summit", day: "2026-11-01", score: 1 }, // too old
    ];
    const b = buildBoard(members, "a", [], dailies, "week", NOW);
    expect(b.daily.games).toEqual([
      { game: "hotair", rows: [{ rank: 1, name: "Ann", me: true, score: 50 }] },
      { game: "summit", rows: [{ rank: 1, name: "Bob", me: false, score: 100 }, { rank: 2, name: "Ann", me: true, score: 80 }] },
    ]);
    expect(b.daily.week).toEqual([{ rank: 1, name: "Ann", me: true, points: 230, days: 2 }, { rank: 2, name: "Bob", me: false, points: 100, days: 1 }]);
  });
});
