import { describe, expect, it } from "vitest";
import { gameName } from "./gameName";

describe("gameName", () => {
  it("names the dailies the browser builds itself", () => {
    expect(gameName("swap")).toBe("Daily Letter Swap");
    expect(gameName("chain:nba")).toMatch(/^Six Degrees · /);
    expect(gameName("daily:summit")).toBe("Daily Summit");
  });
});
