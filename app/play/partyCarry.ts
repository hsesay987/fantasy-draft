// What a party game's setup screen opens on: the room's last game's settings, so a host doesn't set drinking, teams
// and buzzers again before every game of a night or tournament. Settings every party game shares carry into any game
// that has them; a game's own settings (its length, modes and rounds) carry only when the same game is played again.
import { TEAM_MIN_PLAYERS } from "../topicDraft/formats/partytrivia";
import { ELIMINATION_FORMATS } from "../topicDraft/party/elimination";
import { compactTeams, type TeamMap } from "./teamMoves";
import type { FormatId, GameSetup } from "./types";

/** Party games that can be played in teams. */
export const TEAM_FORMATS = new Set<FormatId>(["partytrivia", "vote", "imposter", "vowelparty", "pecking", "sayless", "npat"]);
/** Party games where players can buzz in at the table instead of answering on phones. */
export const BUZZ_FORMATS = new Set<FormatId>(["partytrivia", "vowelparty", "sayless"]);
const VOWEL = new Set<FormatId>(["vowelplay", "vowelparty"]);

/** The length choices a game offers (questions, words, clue rounds or cards). */
export function lengthChoices(format: FormatId): number[] {
  if (format === "imposter") return [1, 2, 3];
  if (format === "pecking") return [4, 6, 8, 10];
  if (format === "partytrivia" || VOWEL.has(format)) return [10, 15, 20];
  return [5, 8, 12];
}
/** The length a game opens on when nothing carries over. */
export const defaultLength = (format: FormatId) => (format === "imposter" ? 2 : format === "partytrivia" ? 10 : format === "vowelplay" ? 15 : format === "vowelparty" ? 10 : format === "pecking" ? 6 : 8);

export type Carry = {
  drinking: boolean; showVotes: boolean; teams: number; teamMap: TeamMap; answer: "phones" | "buzz"; elimination: boolean;
  /** Only when the same game is played again. */
  length?: number; vowelMode?: "first" | "duel"; vowelAnswer?: "voice" | "type"; peckMode?: GameSetup["opts"]["peckMode"];
  ending?: "guess" | "vote"; imposterGets?: "hint" | "decoy";
  saylessRounds?: number; saylessWords?: number; saylessSlack?: number; saylessGuard?: boolean;
  npatRounds?: number; npatSeconds?: number; npatHard?: boolean; npatStop?: boolean;
};

const inRange = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : undefined);
const oneOf = <T>(v: unknown, xs: readonly T[]) => (xs.includes(v as T) ? (v as T) : undefined);
const bool = (v: unknown) => (typeof v === "boolean" ? v : undefined);

/** The settings `format`'s setup opens on, from the room's last game (`null`: none yet). `seats` is who is in the room now. */
export function carryOver(format: FormatId, last: Pick<GameSetup, "format" | "opts"> | null | undefined, seats: string[]): Carry {
  const o = last?.opts;
  const lastTeams = o && TEAM_FORMATS.has(format) && seats.length >= TEAM_MIN_PLAYERS && o.teams >= 2 ? compactTeams(seats, o.teams, o.teamMap ?? {}) : { teams: 0, teamMap: {} };
  const carry: Carry = {
    drinking: o?.drinking === true,
    showVotes: o?.showVotes !== false,
    ...lastTeams,
    answer: o?.answer === "buzz" && BUZZ_FORMATS.has(format) ? "buzz" : "phones",
    elimination: o?.elimination === true && ELIMINATION_FORMATS.has(format),
  };
  if (!o || !last) return carry;
  if (VOWEL.has(format) && VOWEL.has(last.format)) Object.assign(carry, { vowelMode: oneOf(o.vowelMode, ["first", "duel"] as const), vowelAnswer: oneOf(o.vowelAnswer, ["voice", "type"] as const) });
  if (last.format !== format) return carry;
  const length = oneOf(o.teamSize, lengthChoices(format));
  return {
    ...carry,
    ...(length !== undefined && format !== "sayless" ? { length } : {}),
    ...(format === "pecking" ? { peckMode: oneOf(o.peckMode, ["rank", "name", "mixed"] as const) } : {}),
    ...(format === "imposter" ? { ending: oneOf(o.ending, ["guess", "vote"] as const), imposterGets: oneOf(o.imposterGets, ["hint", "decoy"] as const) } : {}),
    ...(format === "sayless" ? { saylessRounds: inRange(o.saylessRounds, 1, 10), saylessWords: inRange(o.saylessWords, 2, 8), saylessSlack: inRange(o.saylessSlack, 0, 15), saylessGuard: bool(o.saylessGuard) } : {}),
    ...(format === "npat" ? { npatRounds: o.npatStyle === "question" ? undefined : inRange(o.npatRounds, 1, 8), npatSeconds: oneOf(o.npatSeconds, [45, 60, 90]), npatHard: bool(o.npatHard), npatStop: bool(o.npatStop) } : {}),
  };
}
