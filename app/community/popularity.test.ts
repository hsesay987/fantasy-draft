import { describe, expect, it } from "vitest";
import { communityBadge, popularity } from "./popularity";

describe("popularity", () => {
  it("shows the share of thumbs up and the plays once there are 3 votes", () => {
    expect(popularity({ likes: 23, dislikes: 2, plays: 340 })).toBe("92% liked · 340 plays");
    expect(popularity({ likes: 3, dislikes: 0, plays: 1 })).toBe("100% liked · 1 play");
  });
  it("calls a game with fewer than 3 votes new, so one vote never reads 100%", () => {
    expect(popularity({ likes: 1, dislikes: 0, plays: 12 })).toBe("New · 12 plays");
    expect(popularity({ likes: 0, dislikes: 0, plays: 1_250 })).toBe("New · 1,250 plays");
  });
});

describe("communityBadge", () => {
  it("marks a player's creation, and not one an admin made official", () => {
    expect(communityBadge({ source: "community" })).toBe("Community");
    expect(communityBadge({})).toBe("Community");
    expect(communityBadge({ source: "official" })).toBe("");
  });
});
