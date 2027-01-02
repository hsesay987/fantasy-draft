import { expect, it } from "vitest";
import { endSessionsBefore, sessionCut, sessionEnded } from "./sessions";

it("ends sign-ins made before a password change, and keeps the one made with it", () => {
  const cut = sessionCut(1_700_000_000_900);
  expect(sessionEnded("u", 1)).toBe(false);
  endSessionsBefore("u", cut);
  expect(sessionEnded("u", 1_699_999_999)).toBe(true);
  expect(sessionEnded("u", undefined)).toBe(true);
  expect(sessionEnded("u", 1_700_000_000)).toBe(false);
  expect(sessionEnded("someone else", 1)).toBe(false);
});

it("never moves back when an older copy is loaded", () => {
  endSessionsBefore("v", new Date(5000));
  endSessionsBefore("v", new Date(2000));
  expect(sessionEnded("v", 4)).toBe(true);
});
