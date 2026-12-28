// NBA, NFL and Cartoon stat drafts: how the online pages list them and where they link.
export type League = "NBA" | "NFL" | "CARTOON";
/** Stat drafts as Spin Draft on the wheel: `topic` is the pool, and no login is needed. */
export const STAT_LEAGUES: { league: League; title: string; blurb: string; topic: string; premium: boolean }[] = [
  { league: "NBA", title: "NBA stat draft", blurb: "Spin an era and a team, draft who really played there.", topic: "nba", premium: false },
  { league: "NFL", title: "NFL stat draft", blurb: "Spin an era and a team, draft the gridiron greats.", topic: "nfl", premium: false },
  { league: "CARTOON", title: "Cartoon stat draft", blurb: "Spin a show, draft from its cast. Or draft the shows.", topic: "cartoons", premium: false },
];

/** The TopPic setup for a stat draft, set to open an online room when `online`. */
export const statDraftHref = (topic: string, online = false) => `/play/spin?pool=${topic}${online ? "&online=1" : ""}`;

export const statRoomHref = (code: string, league: League) => `/online/room/${code}?league=${league}`;
