import { describe, expect, it } from "vitest";
import { checkNight, isRoomTime, nextStart, nightIcs, nthDate, zonedToUtc } from "./gameNights";

const base = { title: "Friday games", date: "2026-12-11", time: "20:00", timeZone: "America/New_York", repeat: "weekly" as const, note: "" };

describe("game night times", () => {
  it("checks what was typed", () => {
    expect(checkNight(base)).toEqual({ ok: true, data: base });
    expect(checkNight({ ...base, title: "  " })).toMatchObject({ ok: true, data: { title: "Game night" } });
    expect(checkNight({ ...base, date: "2026-02-30" })).toEqual({ ok: false, error: "Pick a date." });
    expect(checkNight({ ...base, time: "24:00" })).toEqual({ ok: false, error: "Pick a start time." });
    expect(checkNight({ ...base, timeZone: "Mars/Olympus" })).toEqual({ ok: false, error: "Unknown time zone." });
    expect(checkNight({ ...base, repeat: "daily" })).toMatchObject({ ok: true, data: { repeat: "none" } });
  });

  it("turns a local time into the right instant, through daylight saving", () => {
    expect(zonedToUtc("2026-12-11", "20:00", "America/New_York").toISOString()).toBe("2026-12-12T01:00:00.000Z");
    expect(zonedToUtc("2026-07-10", "20:00", "America/New_York").toISOString()).toBe("2026-07-11T00:00:00.000Z");
    expect(zonedToUtc("2026-12-11", "20:00", "Europe/London").toISOString()).toBe("2026-12-11T20:00:00.000Z");
  });

  it("repeats weekly, every two weeks and monthly", () => {
    expect(nthDate("2026-12-11", "weekly", 3)).toBe("2027-01-01");
    expect(nthDate("2026-12-11", "biweekly", 1)).toBe("2026-12-25");
    expect(nthDate("2027-01-31", "monthly", 1)).toBe("2027-02-28");
    expect(nthDate("2027-01-31", "monthly", 2)).toBe("2027-03-31");
  });

  it("finds the next night, keeping tonight's up while it runs", () => {
    const fri = zonedToUtc("2026-12-11", "20:00", "America/New_York").getTime();
    expect(nextStart(base, fri - 1000)?.getTime()).toBe(fri);
    expect(nextStart(base, fri + 2 * 3600_000)?.getTime()).toBe(fri);
    expect(nextStart(base, fri + 4 * 3600_000)?.toISOString()).toBe(zonedToUtc("2026-12-18", "20:00", "America/New_York").toISOString());
    // Clocks change in March: still 8 pm local.
    expect(nextStart(base, Date.parse("2027-03-15T00:00:00Z"))?.toISOString()).toBe("2027-03-20T00:00:00.000Z");
    expect(nextStart({ ...base, repeat: "none" }, fri + 4 * 3600_000)).toBeNull();
  });

  it("opens the room from an hour before", () => {
    const start = new Date("2026-12-12T01:00:00Z");
    expect(isRoomTime(start, start.getTime() - 61 * 60_000)).toBe(false);
    expect(isRoomTime(start, start.getTime() - 59 * 60_000)).toBe(true);
    expect(isRoomTime(null, 0)).toBe(false);
  });

  it("writes a repeating calendar event in the host's time zone", () => {
    const ics = nightIcs({ ...base, id: "n1", note: "Bring snacks, please; ok" }, "The Crew", "https://toppic.io/groups/g1", new Date("2026-12-01T00:00:00Z"));
    expect(ics).toContain("DTSTART;TZID=America/New_York:20261211T200000");
    expect(ics).toContain("RRULE:FREQ=WEEKLY");
    expect(ics).toContain("SUMMARY:Friday games · The Crew");
    expect(ics).toContain("DESCRIPTION:Bring snacks\\, please\\; ok\\n\\nJoin on TopPic: https://toppic.io/groups/g1");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
    expect(nightIcs({ ...base, id: "n1", repeat: "none" }, "G", "u")).not.toContain("RRULE");
  });
});
