import { describe, expect, it } from "vitest";
import { checkUsername, USERNAME_RULES } from "./username";

describe("usernames", () => {
  it("keeps the case typed and gives a lowercase key", () => {
    expect(checkUsername("  Grim_99 ")).toEqual({ ok: true, value: "Grim_99", key: "grim_99" });
  });
  it("needs 3 to 20 letters, numbers or underscores, starting with a letter", () => {
    expect(checkUsername("ab").ok).toBe(false);
    expect(checkUsername("a".repeat(21)).ok).toBe(false);
    expect(checkUsername("9lives").ok).toBe(false);
    expect(checkUsername("_under").ok).toBe(false);
    expect(checkUsername("has space").ok).toBe(false);
    expect(checkUsername("dash-name").ok).toBe(false);
    expect(checkUsername("Zoë").ok).toBe(false);
    expect(checkUsername("abc").ok).toBe(true);
    expect(checkUsername("a".repeat(20)).ok).toBe(true);
  });
  it("refuses names that pretend to be the site or staff, in any case or with numbers", () => {
    for (const n of ["admin", "Admin1", "TopPic", "toppic_games", "moderator", "Support", "system", "guest", "host", "owner", "staff"]) {
      expect(checkUsername(n)).toMatchObject({ ok: false });
    }
    // Short words are blocked alone or with numbers or an underscore after; real names that start with them are fine.
    for (const n of ["host_1", "Mod", "mod99", "guest_42"]) expect(checkUsername(n)).toMatchObject({ ok: false });
    for (const n of ["hosted", "Modric", "ghost", "Guesty", "owners"]) expect(checkUsername(n).ok).toBe(true);
    // Long ones are blocked at the start of any name.
    for (const n of ["AdminPete", "toppicfan", "SupportDesk"]) expect(checkUsername(n)).toMatchObject({ ok: false });
  });
  it("explains the rules", () => {
    expect(checkUsername("x")).toEqual({ ok: false, error: USERNAME_RULES });
  });
});
