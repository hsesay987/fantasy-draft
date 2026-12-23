import { describe, expect, it } from "vitest";
import { pollDelay } from "./livePoll";

describe("pollDelay", () => {
  it("polls fast only while the live connection is down", () => {
    expect(pollDelay({ connected: false, hidden: false }, 2000, 30000)).toBe(2000);
    expect(pollDelay({ connected: true, hidden: false }, 2000, 30000)).toBe(30000);
  });

  it("stops polling while the tab is hidden", () => {
    expect(pollDelay({ connected: false, hidden: true }, 2000, 30000)).toBeNull();
    expect(pollDelay({ connected: true, hidden: true }, 2000, 30000)).toBeNull();
  });
});
