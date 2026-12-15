import type { GameState } from "../topicDraft/core";
import type { Action } from "../topicDraft/core";
import type { Story, Verdict } from "./judging";
import type { FormatId, GameSetup } from "./types";
import type { Tournament, standings } from "../topicDraft/party/tournament";
import type { QuizData } from "../topicDraft/trivia/types";
import { identityHeaders } from "../lib/plan";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** One player out of the current game: the round they went out in and the place they finished. */
export type OutEntry = { name: string; round: number; place: number };

export type RoomSnapshot = {
  code: string;
  status: "lobby" | "playing" | "done";
  version: number;
  /** The game's clock, which stands still while the host has a party game paused. */
  serverNow: number;
  /** When the current turn began on the game clock; the pick timer counts from it. */
  turnStartedAt?: number;
  /** True while the host has the running party game paused. */
  paused?: boolean;
  /** Null until the host picks a game. */
  setup: GameSetup | null;
  /** `guest`: no account behind the seat. Missing from older servers. */
  seats: { name: string; host: boolean; left: boolean; screen: boolean; guest?: boolean }[];
  /** The host's room settings, once set. Missing from older servers and rooms nobody set up. */
  listing?: RoomListing;
  /** Reels may film here: a private room, never opened to strangers. Missing from older servers, which means no. */
  filmable?: boolean;
  /** True when this seat is the screen host: it never plays and sees the public view. */
  screen: boolean;
  /** The night's tournament, if one was started; stays after it is done. */
  tournament?: Tournament & { standings: ReturnType<typeof standings> };
  me: string | null;
  state: GameState | null;
  verdict: Verdict | null;
  /** Drafts: the play-by-play under the result, once written. Missing from older servers. */
  story?: Story | null;
  /** `linked`: a one-team Mind Link game, and whether the room linked. */
  played: { format: string; pool: string; title?: string; deck?: string; winner: string | null; linked?: boolean }[];
  /** An NBA, NFL or Cartoon stat draft room the host opened for the group. */
  statLink: { code: string; league: "NBA" | "NFL" | "CARTOON" } | null;
  /** Elimination mode: who is out of the current game, in order. Missing from older servers. */
  out?: OutEntry[];
};

/** A room's settings: listed on Find a room or not, its name, how many seats, locked, and whether it starts when full. */
export type RoomListing = { public: boolean; title: string; size: number; locked: boolean; autoStart: boolean };
/** A room on Find a room. */
export type PublicRoom = { code: string; title: string; game: string | null; format: string | null; players: number; size: number; host: string; status: "lobby" | "playing" | "done"; locked: boolean; mature: boolean; joinable: boolean };

const seatKey = (code: string) => `toppic:v2:seat:${code.toUpperCase()}`;
export const saveToken = (code: string, token: string) => {
  try {
    localStorage.setItem(seatKey(code), token);
  } catch {
    /* storage unavailable */
  }
};
export const loadToken = (code: string): string | null => {
  try {
    return localStorage.getItem(seatKey(code));
  } catch {
    return null;
  }
};
export const clearToken = (code: string) => {
  try {
    localStorage.removeItem(seatKey(code));
  } catch {
    /* ignore */
  }
};

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  try {
    // Signed-in players send their login, so the room seats them under their username.
    const res = await fetch(`${API_URL}/play-rooms${path}`, { ...init, headers: { "Content-Type": "application/json", ...identityHeaders(), ...(init?.headers ?? {}) } });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({} as never)) };
  } catch {
    return { ok: false, status: 0, data: { error: "Can't reach the game server" } as never };
  }
}

/** Open a room. Pass a setup to pick the first game now, or null to pick it in the lobby. */
/** `isPublic` lists the room on the public rooms page (the API asks for an account). */
export const createRoom = (setup: GameSetup | null, name: string, isPublic = false) => call<{ code: string; token: string; snapshot: RoomSnapshot; pro?: boolean }>("", { method: "POST", body: JSON.stringify({ setup, name, public: isPublic }) });
export const joinRoom = (code: string, name: string) => call<{ code: string; token: string; snapshot: RoomSnapshot }>(`/${code.toUpperCase()}/join`, { method: "POST", body: JSON.stringify({ name }) });
export const getRoom = (code: string, token: string | null) => call<RoomSnapshot>(`/${code.toUpperCase()}${token ? `?token=${token}` : ""}`);
export const startRoom = (code: string, token: string) => call<RoomSnapshot>(`/${code.toUpperCase()}/start`, { method: "POST", body: JSON.stringify({ token }) });
export const sendAction = (code: string, token: string, action: Omit<Action, "by"> & { by?: string }) =>
  call<{ ok: boolean; snapshot: RoomSnapshot }>(`/${code.toUpperCase()}/action`, { method: "POST", body: JSON.stringify({ token, action }) });
export const setRoomGame = (code: string, token: string, setup: GameSetup) => call<RoomSnapshot>(`/${code.toUpperCase()}/game`, { method: "POST", body: JSON.stringify({ token, setup }) });
export const roomToLobby = (code: string, token: string) => call<RoomSnapshot>(`/${code.toUpperCase()}/lobby`, { method: "POST", body: JSON.stringify({ token }) });
export const setStatLink = (code: string, token: string, link: RoomSnapshot["statLink"]) => call<RoomSnapshot>(`/${code.toUpperCase()}/stat-link`, { method: "POST", body: JSON.stringify({ token, link }) });
export const setScreen = (code: string, token: string, on: boolean) => call<RoomSnapshot>(`/${code.toUpperCase()}/screen`, { method: "POST", body: JSON.stringify({ token, on }) });
/** `plan`: each game as its format, or `{ format, pools }` with the topics picked for it. */
export const startTournament = (code: string, token: string, plan: (FormatId | { format: FormatId; pools: string[] })[], cut = 0) => call<RoomSnapshot>(`/${code.toUpperCase()}/tournament`, { method: "POST", body: JSON.stringify({ token, plan, cut }) });
export const endTournament = (code: string, token: string) => call<RoomSnapshot>(`/${code.toUpperCase()}/tournament/end`, { method: "POST", body: JSON.stringify({ token }) });
export const leaveRoom = (code: string, token: string) => call<{ ok: boolean }>(`/${code.toUpperCase()}/leave`, { method: "POST", body: JSON.stringify({ token }) });

/** The host changes the room's settings. Send only what changed. */
export const setListing = (code: string, token: string, patch: Partial<RoomListing>) => call<RoomSnapshot>(`/${code.toUpperCase()}/listing`, { method: "POST", body: JSON.stringify({ token, ...patch }) });
export const handHost = (code: string, token: string, name: string) => call<RoomSnapshot>(`/${code.toUpperCase()}/host`, { method: "POST", body: JSON.stringify({ token, name }) });
export const endGame = (code: string, token: string) => call<RoomSnapshot>(`/${code.toUpperCase()}/end`, { method: "POST", body: JSON.stringify({ token }) });
export const kickPlayer = (code: string, token: string, name: string) => call<RoomSnapshot>(`/${code.toUpperCase()}/kick`, { method: "POST", body: JSON.stringify({ token, name }) });
/** Report a player, or the room itself when `target` is left out. */
export const reportRoom = (code: string, token: string, reason: string, target?: string) => call<{ ok: boolean }>(`/${code.toUpperCase()}/report`, { method: "POST", body: JSON.stringify({ token, reason, target }) });
export const publicRooms = (mature: boolean) => call<{ rooms: PublicRoom[] }>(`/public${mature ? "?mature=1" : ""}`);

/** Online matchmaking: where a search stands. `matched` carries the seat in the room the server made. */
export type MatchStatus = { status: "waiting"; waiting: number; need: number } | { status: "matching" } | { status: "matched"; code: string; token: string } | { status: "gone" };
/** Join the queue for this game. Signed-in players are seated under their username, so `name` is for guests. */
export const findMatch = (setup: GameSetup, name: string) => call<MatchStatus & { ticket: string }>("/match", { method: "POST", body: JSON.stringify({ setup, name }) });
export const pollMatch = (ticket: string) => call<MatchStatus>(`/match/${encodeURIComponent(ticket)}`);
export const cancelMatch = (ticket: string) => call<{ ok: boolean }>(`/match/${encodeURIComponent(ticket)}/cancel`, { method: "POST", body: "{}" });

/** Jeopardy and Feud questions come from the server's trivia bank (AI-written, checked, rotated). Null = use the bundled set. */
export async function fetchQuiz(format: "jeopardy" | "feud", pool: string, avoid: string[], rounds = 5): Promise<QuizData | null> {
  try {
    const res = await fetch(`${API_URL}/trivia/${format}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pool, avoid, rounds }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (format === "jeopardy" && Array.isArray(j.categories) && j.categories.length >= 4) return { categories: j.categories };
    if (format === "feud" && Array.isArray(j.surveys) && j.surveys.length >= 3) return { surveys: j.surveys };
    return null;
  } catch {
    return null;
  }
}
