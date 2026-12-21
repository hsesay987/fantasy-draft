import { describe, expect, it } from "vitest";
import { addToPlan, championTitle, dropFromPlan, fitsTable, seatsMost, seatsNeeded, moveInPlan, planEntries, planReady, PLAN_MAX, resultsActions, setSlotPools, slotsOf, standingRows, surpriseLineup, surprisePlan, type PlanSlot, type Standing } from "./tournamentPlan";
import type { FormatId } from "./types";
import { PARTY_GAMES } from "./formats";
import { topicOptions } from "./topicOptions";
import { poolIdsFor } from "../topicDraft/party/pools";

const row = (name: string, total: number, extra: Partial<Standing> = {}): Standing => ({ name, total, last: 0, left: false, rank: 1, ...extra });

describe("plan building", () => {
  it("adds in order, allows repeats, and stops at the most a tournament takes", () => {
    let plan: FormatId[] = [];
    plan = addToPlan(plan, "vowelparty");
    plan = addToPlan(plan, "vote");
    plan = addToPlan(plan, "vowelparty");
    expect(plan).toEqual(["vowelparty", "vote", "vowelparty"]);
    for (let i = 0; i < 10; i++) plan = addToPlan(plan, "imposter");
    expect(plan).toHaveLength(PLAN_MAX);
  });

  it("removes only the tapped slot, even when the game repeats", () => {
    expect(dropFromPlan(["vote", "imposter", "vote"], 2)).toEqual(["vote", "imposter"]);
    expect(dropFromPlan(["vote", "imposter", "vote"], 0)).toEqual(["imposter", "vote"]);
  });

  it("is ready with 2 to 8 games", () => {
    expect(planReady(["vote"])).toBe(false);
    expect(planReady(["vote", "vote"])).toBe(true);
    expect(planReady(Array(9).fill("vote"))).toBe(false);
  });

  it("only fits games the table can start", () => {
    expect(fitsTable("imposter", 2)).toBe(false);
    expect(fitsTable("imposter", 3)).toBe(true);
    expect(fitsTable("mafia", 3)).toBe(false);
    expect(fitsTable("snake", 6)).toBe(true);
    expect(fitsTable("snake", 7)).toBe(false); // drafts take six
    expect(fitsTable("vote", 12)).toBe(true);
  });

  it("surprise picks distinct games while there are enough, then repeats", () => {
    const four = surprisePlan(["vote", "imposter", "insync", "vowelparty", "mafia"], () => 0.5);
    expect(four).toHaveLength(4);
    expect(new Set(four).size).toBe(4);
    const two: FormatId[] = ["vote", "insync"];
    const plan = surprisePlan(two, () => 0.99);
    expect(plan).toHaveLength(4);
    expect(plan.every((f) => two.includes(f))).toBe(true);
    expect(new Set(plan.slice(0, 2)).size).toBe(2);
    expect(surprisePlan([])).toEqual([]);
  });
});

describe("lineup slots", () => {
  const slot = (format: FormatId, pools: string[] | null = null): PlanSlot => ({ format, pools });

  it("adds, removes and moves slots, keeping each slot's topics with it", () => {
    let plan: PlanSlot[] = [];
    plan = addToPlan(plan, slot("imposter", ["villains"]));
    plan = addToPlan(plan, slot("vowelparty", ["superheroes", "villains"]));
    plan = addToPlan(plan, slot("vote"));
    expect(moveInPlan(plan, 2, -1).map((s) => s.format)).toEqual(["imposter", "vote", "vowelparty"]);
    expect(moveInPlan(plan, 0, 1)[1]).toEqual(slot("imposter", ["villains"]));
    expect(moveInPlan(plan, 0, -1)).toEqual(plan); // already first
    expect(moveInPlan(plan, 2, 1)).toEqual(plan); // already last
    expect(dropFromPlan(plan, 1)).toEqual([slot("imposter", ["villains"]), slot("vote")]);
    expect(setSlotPools(plan, 2, ["happen"])[2]).toEqual(slot("vote", ["happen"]));
    expect(setSlotPools(plan, 0, null)[0]).toEqual(slot("imposter"));
    expect(plan[0]).toEqual(slot("imposter", ["villains"])); // never changed in place
  });

  it("stops at the most a tournament takes", () => {
    let plan: PlanSlot[] = [];
    for (let i = 0; i < 12; i++) plan = addToPlan(plan, slot("vote"));
    expect(plan).toHaveLength(PLAN_MAX);
    expect(planReady(plan)).toBe(true);
    expect(planReady(plan.slice(0, 1))).toBe(false);
  });

  it("surprise gives a random topic only to games that have topics", () => {
    const topics: Partial<Record<FormatId, string[]>> = { imposter: ["villains", "superheroes"], vote: ["wrong", "icks"] };
    const plan = surpriseLineup(["imposter", "mafia", "vote", "insync"], (f) => topics[f] ?? [], () => 0.5);
    expect(plan).toHaveLength(4);
    for (const s of plan) {
      if (topics[s.format]) {
        expect(s.pools).toHaveLength(1);
        expect(topics[s.format]).toContain(s.pools![0]);
      } else expect(s.pools).toBeNull();
    }
    expect(surpriseLineup([], () => [])).toEqual([]);
  });

  it("sends set topics with the format and unset ones as the bare format, and reads a snapshot back", () => {
    expect(planEntries([slot("imposter", ["villains"]), slot("vote")])).toEqual([{ format: "imposter", pools: ["villains"] }, "vote"]);
    expect(slotsOf({ plan: ["imposter", "vote"], topics: [["villains"], null] })).toEqual([slot("imposter", ["villains"]), slot("vote")]);
    expect(slotsOf({ plan: ["imposter", "vote"] } as never)).toEqual([slot("imposter"), slot("vote")]); // a server from before topics
  });
});

describe("champion title", () => {
  it("names the one leader", () => {
    expect(championTitle([row("Ann", 9), row("Bob", 6)])).toBe("Ann wins the night");
  });
  it("shares the night on a tie", () => {
    expect(championTitle([row("Ann", 9), row("Bob", 9), row("Cy", 2)])).toBe("Ann and Bob share the night");
    expect(championTitle([row("Ann", 4), row("Bob", 4), row("Cy", 4)])).toBe("Ann, Bob and Cy share the night");
  });
  it("counts a player who left", () => {
    expect(championTitle([row("Bob", 5), row("Ann", 7, { left: true })])).toBe("Ann wins the night");
  });
  it("has no winner when nobody scored", () => {
    expect(championTitle([])).toBe("Nobody wins the night");
    expect(championTitle([row("Ann", 0)])).toBe("Nobody wins the night");
  });
});

describe("standing rows", () => {
  it("maps totals, the last game and left players, keeping each seat's sprite", () => {
    const rows = standingRows([row("Bob", 8, { last: 5 }), row("Ann", 6, { last: 3 }), row("Dee", 2, { left: true })], ["Ann", "Bob", "Cy"]);
    expect(rows).toEqual([
      { name: "Bob", score: 8, seat: 1, last: 5 },
      { name: "Ann", score: 6, seat: 0, last: 3 },
      { name: "Dee", score: 2, seat: 5, left: true },
    ]);
  });

  it("a lineup can hold Pecking Order with its own list, for any table of two or more", () => {
    expect(fitsTable("pecking", 2)).toBe(true);
    expect(fitsTable("pecking", 1)).toBe(false);
    const slot = (format: FormatId, pools: string[] | null = null): PlanSlot => ({ format, pools });
    const plan = addToPlan<PlanSlot>([], slot("pecking", ["cities"]));
    expect(plan).toEqual([slot("pecking", ["cities"])]);
    expect(setSlotPools(plan, 0, ["rivers", "mountains"])[0]).toEqual(slot("pecking", ["rivers", "mountains"]));
  });

  it("a lineup can hold Say Less with its own deck, for any table of two or more", () => {
    expect(fitsTable("sayless", 2)).toBe(true);
    expect(fitsTable("sayless", 1)).toBe(false);
    const slot = (format: FormatId, pools: string[] | null = null): PlanSlot => ({ format, pools });
    const plan = addToPlan<PlanSlot>([], slot("sayless", ["easy"]));
    expect(plan).toEqual([slot("sayless", ["easy"])]);
    expect(setSlotPools(plan, 0, ["hard", "medium"])[0]).toEqual(slot("sayless", ["hard", "medium"]));
  });
});

describe("resultsActions", () => {
  const tour = (plan: FormatId[], index: number, done = false) => ({ plan, index, done });
  it("gives a guest nothing to press", () => {
    expect(resultsActions(false, "sayless")).toEqual({ lobby: false, rematch: false });
  });
  it("lets the host rematch outside a tournament", () => {
    expect(resultsActions(true, "sayless")).toEqual({ lobby: true, rematch: true });
  });
  it("keeps the way back to the lobby when the next planned game differs", () => {
    expect(resultsActions(true, "sayless", tour(["sayless", "vote"], 1))).toEqual({ lobby: true, rematch: false });
  });
  it("allows a rematch when the next planned game is the same, or the tournament is over", () => {
    expect(resultsActions(true, "vote", tour(["vote", "vote"], 1))).toEqual({ lobby: true, rematch: true });
    expect(resultsActions(true, "vote", tour(["sayless", "vote"], 2, true))).toEqual({ lobby: true, rematch: true });
  });
});

describe("NPAT in a tournament", () => {
  it("can be added with its own set, and needs 2 players", () => {
    const slot = (format: FormatId, pools: string[] | null = null): PlanSlot => ({ format, pools });
    const plan = addToPlan<FormatId>(["imposter"], "npat");
    expect(plan).toEqual(["imposter", "npat"]);
    expect(setSlotPools(plan.map((f) => slot(f)), 1, ["food"])[1]).toEqual(slot("npat", ["food"]));
    expect(fitsTable("npat", 2)).toBe(true);
    expect(fitsTable("npat", 1)).toBe(false);
  });
});

describe("seatsNeeded for Dodge", () => {
  it("needs three players, so a round is more than one match or one dodge", () => {
    expect(seatsNeeded("dodge")).toBe(3);
    expect(fitsTable("dodge", 2)).toBe(false);
    expect(fitsTable("dodge", 3)).toBe(true);
  });
});

describe("Top Rung in a tournament", () => {
  it("is in the lineup, takes a trivia topic for its slot, and needs 2 players", () => {
    const slot = (format: FormatId, pools: string[] | null = null): PlanSlot => ({ format, pools });
    expect(PARTY_GAMES.map((g) => g.id)).toContain("toprung");
    const topic = topicOptions("toprung")[0]!.id;
    expect(poolIdsFor("toprung")).toContain(topic);
    const plan = setSlotPools([slot("vote"), slot("toprung")], 1, [topic]);
    expect(planEntries(plan)).toEqual(["vote", { format: "toprung", pools: [topic] }]);
    expect(fitsTable("toprung", 2)).toBe(true);
    expect(fitsTable("toprung", 1)).toBe(false);
  });
});

describe("Mind Link in a tournament", () => {
  it("is in the lineup, takes its word pool for its slot, and needs 2 players", () => {
    const slot = (format: FormatId, pools: string[] | null = null): PlanSlot => ({ format, pools });
    expect(PARTY_GAMES.map((g) => g.id)).toContain("mindlink");
    expect(poolIdsFor("mindlink")).toEqual(["words"]);
    const plan = setSlotPools([slot("vote"), slot("mindlink")], 1, ["words"]);
    expect(planEntries(plan)).toEqual(["vote", { format: "mindlink", pools: ["words"] }]);
    expect(fitsTable("mindlink", 2)).toBe(true);
    expect(fitsTable("mindlink", 1)).toBe(false);
  });
});

import { championTitle as champ, standingRows as rowsOf } from "./tournamentPlan";
describe("tournament cut on the leaderboard", () => {
  const st = [
    { name: "Ann", total: 8, last: 5, left: false, rank: 1 },
    { name: "Bo", total: 6, last: 3, left: false, rank: 2 },
    { name: "Cy", total: 8, last: 0, left: false, rank: 3, cut: 1 },
  ];
  it("cut players never win the night and are flagged on the board", () => {
    expect(champ(st)).toContain("Ann");
    expect(champ(st)).not.toContain("Cy");
    expect(rowsOf(st, ["Ann", "Bo", "Cy"]).find((r) => r.name === "Cy")).toMatchObject({ cut: true });
  });
});

describe("Turncoat", () => {
  it("takes 4 to 10 players, while other party games take 12 and drafts 6", () => {
    expect([3, 4, 10, 11].map((n) => fitsTable("turncoat", n))).toEqual([false, true, true, false]);
    expect([seatsMost("turncoat"), seatsMost("vote"), seatsMost("snake")]).toEqual([10, 12, 6]);
    expect(PARTY_GAMES.map((g) => g.id)).toContain("turncoat");
    expect(poolIdsFor("turncoat")).toEqual(["everyday"]);
  });
});
