// Calls for squads (friend groups) and their game nights (/groups). Everything but the invite preview needs the account token.
import { API_URL } from "../play/onlineApi";
import type { Repeat } from "../topicDraft/gameNights";

export type Res<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

/** A call to the API; `path` starts at the API root (e.g. "/friends"). Shared with friendsApi. */
export async function request<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<Res<T>> {
  const { token, ...rest } = init;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(rest.headers ?? {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || (res.status === 401 ? "Sign in to do that." : "Something went wrong. Try again.") };
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: "Can't reach the server. Check your connection." };
  }
}
const call = <T>(path: string, init: RequestInit & { token?: string | null } = {}) => request<T>(`/groups${path}`, init);
export const post = (b: unknown = {}) => ({ method: "POST", body: JSON.stringify(b) });

export type SquadCard = { id: string; name: string; owner: boolean; members: number };
export type Member = { key: string; name: string; owner: boolean; me: boolean };
export type Answer = "yes" | "maybe" | "no";
export type Night = {
  id: string; title: string; date: string; time: string; timeZone: string; repeat: Repeat; note: string;
  host: { name: string; me: boolean }; next: string; roomTime: boolean; room: string | null;
  deck: { slug: string; title: string; format: string; unpublished: boolean } | null;
  going: { yes: string[]; maybe: string[]; no: string[]; mine: Answer | null }; canEdit: boolean;
};
export type Squad = { id: string; name: string; inviteCode: string; owner: boolean; room: string | null; members: Member[]; nights: Night[] };
export type BoardPeriod = "week" | "month" | "all";
export type BoardRank = { rank: number; name: string; me: boolean; played: number; wins: number; best: number | null; avg: number | null };
export type Board = {
  period: BoardPeriod;
  daily: { day: string; games: { game: string; rows: { rank: number; name: string; me: boolean; score: number }[] }[]; week: { rank: number; name: string; me: boolean; points: number; days: number }[] };
  games: { game: string; plays: number; rows: BoardRank[]; topics: { pool: string; plays: number; rows: BoardRank[] }[] }[];
  mine: { game: string; rank: number; of: number }[];
};
export type NightForm = { title: string; date: string; time: string; timeZone: string; repeat: Repeat; note: string; deckSlug?: string | null; format?: string | null };

export const groupsApi = {
  mine: (token: string) => call<{ groups: SquadCard[] }>("", { token }),
  create: (token: string, name: string) => call<{ group: { id: string; name: string } }>("", { ...post({ name }), token }),
  board: (token: string, id: string, period: BoardPeriod) => call<{ board: Board }>(`/${id}/board?period=${period}`, { token }),
  view: (token: string, id: string) => call<{ group: Squad }>(`/${id}`, { token }),
  rename: (token: string, id: string, name: string) => call<{ ok: true }>(`/${id}`, { method: "PATCH", body: JSON.stringify({ name }), token }),
  remove: (token: string, id: string) => call<{ ok: true }>(`/${id}`, { method: "DELETE", token }),
  newInvite: (token: string, id: string) => call<{ inviteCode: string }>(`/${id}/invite`, { ...post(), token }),
  leave: (token: string, id: string) => call<{ ok: true }>(`/${id}/leave`, { ...post(), token }),
  kick: (token: string, id: string, key: string) => call<{ ok: true }>(`/${id}/remove`, { ...post({ key }), token }),
  addable: (token: string, id: string) => call<{ friends: { id: string; name: string }[] }>(`/${id}/addable`, { token }),
  addFriend: (token: string, id: string, friendId: string) => call<{ ok: true }>(`/${id}/add`, { ...post({ id: friendId }), token }),
  room: (token: string, id: string, code: string) => call<{ room: string }>(`/${id}/room`, { ...post({ code }), token }),
  preview: (code: string) => call<{ group: { id: string; name: string; members: number } }>(`/invite/${encodeURIComponent(code)}`),
  join: (token: string, code: string) => call<{ group: { id: string } }>(`/invite/${encodeURIComponent(code)}`, { ...post(), token }),
  plan: (token: string, id: string, n: NightForm) => call<{ night: { id: string } }>(`/${id}/nights`, { ...post(n), token }),
  edit: (token: string, nightId: string, n: NightForm) => call<{ ok: true }>(`/nights/${nightId}`, { method: "PUT", body: JSON.stringify(n), token }),
  cancel: (token: string, nightId: string) => call<{ ok: true }>(`/nights/${nightId}`, { method: "DELETE", token }),
  rsvp: (token: string, nightId: string, answer: Answer) => call<{ ok: true }>(`/nights/${nightId}/rsvp`, { ...post({ answer }), token }),
  nightRoom: (token: string, nightId: string, code: string) => call<{ room: string }>(`/nights/${nightId}/room`, { ...post({ code }), token }),
};
