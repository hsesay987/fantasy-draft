// Calls for friends (/friends): requests by username, accept, remove, and the friends leaderboard. Account token needed.
import { post, request, type Board, type BoardPeriod } from "./groupsApi";

export type FriendItem = { id: string; name: string };
export type Friends = { friends: FriendItem[]; incoming: FriendItem[]; outgoing: FriendItem[] };

export const friendsApi = {
  list: (token: string) => request<Friends>("/friends", { token }),
  ask: (token: string, username: string) => request<{ result: "sent" | "friends"; name: string }>("/friends", { ...post({ username }), token }),
  accept: (token: string, id: string) => request<{ ok: true }>(`/friends/${id}/accept`, { ...post(), token }),
  remove: (token: string, id: string) => request<{ ok: true }>(`/friends/${id}`, { method: "DELETE", token }),
  board: (token: string, period: BoardPeriod) => request<{ board: Board }>(`/friends/board?period=${period}`, { token }),
};
