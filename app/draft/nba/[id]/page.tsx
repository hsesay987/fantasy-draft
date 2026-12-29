"use client";

import TEAM_DATA from "@/app/teamData";
import EraDraft, { type Sport } from "../../components/EraDraft";

const ERA_1960s = ["BOS", "LAL", "NYK", "GSW", "DET", "SAC", "PHI", "ATL", "WAS", "CHI", "OKC", "PHX"];
const ERA_1970s = [...ERA_1960s, "HOU", "MIL", "LAC", "CLE", "POR", "UTA", "DEN", "IND", "BKN", "SAS"];
// Timberwolves/Heat/Mavs shouldn't appear in 1980s spins
const ERA_1980s = [...ERA_1970s, "CHA", "ORL", "MIA"];
const ERA_1990s = [...ERA_1980s, "DAL", "MIA", "MIN", "TOR", "MEM"];
/** Teams a spin can land on, by decade; from 2010 on, every team (TOT is a traded player's season total). */
const TEAMS_BY_DECADE: Record<number, string[]> = { 1960: ERA_1960s, 1970: ERA_1970s, 1980: ERA_1980s, 1990: ERA_1990s, 2000: ERA_1990s };

/** Positions besides its own that can fill a slot. Combos like F-C count for both sides; any C fills center. */
const isGuardForward = (pos: string) => pos.includes("F") && pos.includes("G");
const FITS: Record<string, (pos: string) => boolean> = {
  C: (pos) => pos.includes("C"),
  PF: (pos) => pos === "F" || (pos.includes("F") && pos.includes("C")),
  SF: (pos) => pos === "F" || isGuardForward(pos),
  SG: (pos) => pos === "G" || isGuardForward(pos),
  PG: (pos) => pos === "G",
};

const NBA: Sport = {
  league: "NBA",
  teams: TEAM_DATA,
  positions: ["PG", "SG", "SF", "PF", "C"],
  eras: [1960, 1970, 1980, 1990, 2000, 2010, 2020].map((from) => ({ label: `${from}s`, from, to: from + 9 })),
  teamInEra: (team, era) => TEAMS_BY_DECADE[era.from]?.includes(team) ?? team !== "TOT",
  bench: true,
  rematch: true,
  fits: (slot, pos) => pos === slot || !!FITS[slot]?.(pos),
  eraText: (from, to, dash = "–") => `${from ?? "?"}${dash}${to ?? "?"}`,
  photo: (playerId) => `https://www.basketball-reference.com/req/202106291/images/players/${playerId}.jpg`,
  newDraftHref: "/draft/new",
  text: { randomEra: "Random era", spinHint: "Land on a team and an era, then pick from them.", eraLabel: "Era" },
};

export default function NbaDraftPage() {
  return <EraDraft sport={NBA} />;
}
