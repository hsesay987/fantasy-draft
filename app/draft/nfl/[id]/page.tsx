"use client";

import NFL_TEAM_DATA from "@/app/nflTeamData";
import EraDraft, { type Sport } from "../../components/EraDraft";

/** Position tags that fill a slot, when it isn't only the slot's own name. */
const FITS: Record<string, string[]> = {
  FLEX: ["RB", "WR", "TE"],
  DEF: ["DEF", "DST"],
  DST: ["DEF", "DST"],
  "D/ST": ["DEF", "DST"],
  RB: ["RB", "HB"],
};

const NFL: Sport = {
  league: "NFL",
  teams: NFL_TEAM_DATA,
  positions: ["QB", "RB", "WR", "WR", "TE", "FLEX", "DEF"],
  eras: Array.from({ length: 13 }, (_, i) => 2012 + i).map((year) => ({ label: String(year), from: year, to: year })),
  teamInEra: () => true,
  bench: false,
  rematch: false,
  fits: (slot, pos) => pos.split(/[\\/-]/).some((part) => (FITS[slot] ?? [slot]).includes(part.trim())),
  eraText: (from, to) => (!from || !to ? "?" : from === to ? `${from}` : `${from}–${to}`),
  photo: (_playerId, team) => team?.logoUrl || "/logos/default.svg",
  newDraftHref: "/draft/new?league=NFL",
  text: { randomEra: "Random season", spinHint: "Land on a team and a season, then pick from them.", eraLabel: "Season (2012-2024)" },
};

export default function NflDraftPage() {
  return <EraDraft sport={NFL} />;
}
