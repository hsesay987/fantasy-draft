// Game nights for friend groups: when a night happens, how it repeats, and its calendar file.
// A night is stored as the host's local date and time plus their time zone, so "every Friday at 8" stays 8 pm
// through daylight-saving changes. Shared by the API (checks and the next date) and the web app (display, calendar).

export const REPEATS = ["none", "weekly", "biweekly", "monthly"] as const;
export type Repeat = (typeof REPEATS)[number];
export const REPEAT_LABEL: Record<Repeat, string> = { none: "Once", weekly: "Every week", biweekly: "Every two weeks", monthly: "Every month" };

/** A night counts as happening from its start until this long after, so "tonight" stays up while people play. */
export const NIGHT_LENGTH_MS = 3 * 60 * 60 * 1000;
export const TITLE_MAX = 60;
export const NOTE_MAX = 300;
/** The room games a prepared community deck can be played as, by deck kind (the server's customDeck.ts agrees). */
export const DECK_FORMATS: Record<string, string[]> = { vote: ["vote"], insync: ["insync"], sayless: ["sayless"], dodge: ["dodge"], npat: ["npat"], summit: ["partytrivia", "toprung"] };

export type NightInput = { title: string; date: string; time: string; timeZone: string; repeat: Repeat; note: string };
export type NightCheck = { ok: true; data: NightInput } | { ok: false; error: string };

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const squash = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function validTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const parts = (date: string) => {
  const m = DATE.exec(date);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
};
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Checks what a player typed for a night. `note` may be empty; the title defaults to "Game night". */
export function checkNight(raw: unknown): NightCheck {
  const r = (raw ?? {}) as Record<string, unknown>;
  const title = squash(r.title, TITLE_MAX) || "Game night";
  const date = String(r.date ?? "");
  const p = parts(date);
  if (!p || p.m < 1 || p.m > 12 || p.d < 1 || p.d > daysIn(p.y, p.m) || p.y < 2020 || p.y > 2100) return { ok: false, error: "Pick a date." };
  const time = String(r.time ?? "");
  if (!TIME.test(time)) return { ok: false, error: "Pick a start time." };
  const timeZone = String(r.timeZone ?? "");
  if (!validTimeZone(timeZone)) return { ok: false, error: "Unknown time zone." };
  const repeat = (REPEATS as readonly string[]).includes(String(r.repeat)) ? (r.repeat as Repeat) : "none";
  const note = String(r.note ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, NOTE_MAX);
  return { ok: true, data: { title, date, time, timeZone, repeat, note } };
}

/** How far `tz` is ahead of UTC at the instant `t`, in milliseconds. */
function offsetAt(t: number, tz: string): number {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const v: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(t))) if (p.type !== "literal") v[p.type] = Number(p.value);
  return Date.UTC(v.year!, v.month! - 1, v.day!, v.hour! % 24, v.minute!, v.second!) - Math.floor(t / 1000) * 1000;
}

/** The instant a local date and time happen in `tz`. A time skipped by a clock change lands an hour later. */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const p = parts(date)!;
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(p.y, p.m - 1, p.d, hh, mm);
  const first = guess - offsetAt(guess, tz);
  const second = guess - offsetAt(first, tz);
  return new Date(second);
}

/** The local date of the `k`th night (0 is the first). Monthly nights on the 31st fall on the month's last day. */
export function nthDate(date: string, repeat: Repeat, k: number): string {
  const p = parts(date)!;
  let y = p.y, m = p.m, d = p.d;
  if (repeat === "weekly" || repeat === "biweekly") {
    const t = new Date(Date.UTC(y, m - 1, d + k * (repeat === "weekly" ? 7 : 14)));
    y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate();
  } else if (repeat === "monthly") {
    const months = m - 1 + k;
    y = p.y + Math.floor(months / 12); m = (months % 12) + 1;
    d = Math.min(p.d, daysIn(y, m));
  }
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** When the next night starts: the first one that hasn't finished by `now`. Null once a one-off night is over. */
export function nextStart(n: Pick<NightInput, "date" | "time" | "timeZone" | "repeat">, now: number): Date | null {
  const first = zonedToUtc(n.date, n.time, n.timeZone).getTime();
  if (n.repeat === "none") return first + NIGHT_LENGTH_MS > now ? new Date(first) : null;
  const step = n.repeat === "weekly" ? 7 : n.repeat === "biweekly" ? 14 : 28;
  let k = Math.max(0, Math.floor((now - first) / (step * 86_400_000)) - 2);
  for (let i = 0; i < 60; i++, k++) {
    const t = zonedToUtc(nthDate(n.date, n.repeat, k), n.time, n.timeZone).getTime();
    if (t + NIGHT_LENGTH_MS > now) return new Date(t);
  }
  return null;
}

/** True from an hour before a night starts until it is over: the time to open its room. */
export const isRoomTime = (start: Date | null, now: number) => !!start && now >= start.getTime() - 60 * 60 * 1000 && now < start.getTime() + NIGHT_LENGTH_MS;

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const RRULE: Record<Repeat, string | null> = { none: null, weekly: "FREQ=WEEKLY", biweekly: "FREQ=WEEKLY;INTERVAL=2", monthly: "FREQ=MONTHLY" };

/** A calendar file (.ics) for a night, repeating like the night does, in the host's time zone. */
export function nightIcs(n: NightInput & { id: string }, group: string, url: string, now: Date = new Date()): string {
  const local = `${n.date.replace(/-/g, "")}T${n.time.replace(":", "")}00`;
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const rule = RRULE[n.repeat];
  const desc = [n.note, `Join on TopPic: ${url}`].filter(Boolean).join("\n\n");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TopPic//Game nights//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", `UID:${n.id}@toppic.io`, `DTSTAMP:${stamp}`, `DTSTART;TZID=${n.timeZone}:${local}`, "DURATION:PT2H",
    ...(rule ? [`RRULE:${rule}`] : []),
    `SUMMARY:${icsText(`${n.title} · ${group}`)}`, `DESCRIPTION:${icsText(desc)}`, `URL:${url}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
