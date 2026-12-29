// src/lib/scoring/nba.ts

export type NbaPosition = "PG" | "SG" | "SF" | "PF" | "C";

export interface NbaStatLine {
  // Per-game / per-36 type core stats
  ppg: number;
  apg: number;
  rpg: number;
  spg: number;
  bpg: number;

  tsPct?: number | null;
  threeRate?: number | null; // 0–1, proportion of shots that are 3s

  // Advanced box/impact stats (from Advanced.csv etc.)
  per?: number | null;
  ws?: number | null;
  wsPer48?: number | null;
  bpm?: number | null;
  obpm?: number | null;
  dbpm?: number | null;
  vorp?: number | null;
  usgPct?: number | null;

  // On/off & playstyle-ish stuff (from Play By Play / Shooting)
  plusMinusPer100?: number | null; // on_court_plus_minus_per_100_poss
  netPlusMinusPer100?: number | null; // net_plus_minus_per_100_poss

  ptsPer36?: number | null;
  trbPer36?: number | null;
  astPer36?: number | null;
  stlPer36?: number | null;
  blkPer36?: number | null;

  // Accolades / honors (per-season flags)
  allStar?: boolean; // from All Star Selections
  allNBA?: number | null; // 1, 2, 3 (team), null if none
  allDefense?: number | null; // 1, 2, 3 (if you want), null if none
  allRookie?: boolean; // optional, from End Of Season Teams
  mvpShare?: number | null; // 0–1 (pts_won / pts_max)
  dpoyShare?: number | null; // 0–1

  team?: string | null; // franchise normalization helper
}

export interface NbaEraContext {
  eraFrom?: number | null;
  eraTo?: number | null;
}

export interface TeamFitContext {
  position: NbaPosition;
  heightInches: number;
  teamHeights: number[]; // heights of teammates
  teamShooters: number; // count of teammates with decent spacing (3s)
  teamPositions: NbaPosition[];
  teamUsage: number[]; // USG% of teammates
}

function clamp(x: number, min: number, max: number) {
  return Math.max(min, Math.min(max, x));
}

/** A stat nobody recorded (steals and blocks before 1974) counts as 0. */
function normalize(value: number | null | undefined, elite: number): number {
  return clamp((value ?? 0) / elite, 0, 1);
}

/** The mean of every stat any season has. A season without one counts as 0, whichever order the seasons come in. */
export function averageSeasons(seasons: Record<string, any>[]): NbaStatLine {
  const stats = new Set(seasons.flatMap((s) => Object.keys(s).filter((k) => typeof s[k] === "number")));
  return Object.fromEntries([...stats].map((k) => [k, seasons.reduce((sum, s) => sum + (s[k] ?? 0), 0) / seasons.length])) as unknown as NbaStatLine;
}

/* -------------------------------------------------------------------------- */
/* 1. BASE VALUE – “Box Score” Offense & Defense (0–60)                       */
/* -------------------------------------------------------------------------- */

export function baseNbaScore(stat: NbaStatLine, position: NbaPosition): number {
  // Offense core
  const scoring = normalize(stat.ppg, 35); // 35 ppg ~ ultra-elite
  const assists = normalize(stat.apg, 12); // CP3 / Nash range
  const rebounds = normalize(stat.rpg, 16); // Rodman / elite bigs
  const steals = normalize(stat.spg, 3.0);
  const blocks = normalize(stat.bpg, 3.5);

  const efficiency =
    stat.tsPct != null
      ? clamp((stat.tsPct - 0.5) / (0.66 - 0.5), 0, 1) // .50 = avg, .66 = god tier
      : 0.5;

  const spacing =
    stat.threeRate != null ? clamp(stat.threeRate / 0.6, 0, 1) : 0; // ~0.6 = pure gunner

  // Base weights tuned so non-scorers (Draymond / Rodman) are still strong
  // while 30+ ppg monsters still get rewarded.
  let wScoring = 0.3;
  let wPlaymaking = 0.18;
  let wRebounding = 0.17;
  let wDefense = 0.2;
  let wEfficiency = 0.1;
  let wSpacing = 0.05;

  // Position-specific tweaks
  if (position === "PG") {
    wPlaymaking += 0.1;
    wScoring -= 0.05;
    wRebounding -= 0.05;
  } else if (position === "SG") {
    // scorers / wings
    wScoring += 0.05;
    wSpacing += 0.02;
  } else if (position === "SF") {
    // two-way wings
    wDefense += 0.03;
    wSpacing += 0.02;
  } else if (position === "PF" || position === "C") {
    // Bigs: boards + rim protection
    wRebounding += 0.08;
    wDefense += 0.07;
    wPlaymaking -= 0.03;
  }

  const defBox = (steals + blocks) / 2;

  const raw =
    wScoring * scoring +
    wPlaymaking * assists +
    wRebounding * rebounds +
    wDefense * defBox +
    wEfficiency * efficiency +
    wSpacing * spacing;

  // Scale to 0–60
  return clamp(raw * 60, 0, 60);
}

/* -------------------------------------------------------------------------- */
/* 2. ADVANCED VALUE – PER / BPM / WS / On-Off (0–30)                         */
/* -------------------------------------------------------------------------- */

export function advancedNbaScore(stat: NbaStatLine): number {
  const per = stat.per ?? 15; // league avg
  const ws = stat.ws ?? 5;
  const wsPer48 = stat.wsPer48 ?? 0.08; // ~league avg
  const bpm = stat.bpm ?? 0;
  const vorp = stat.vorp ?? 0;
  const netOnOff = stat.netPlusMinusPer100 ?? stat.plusMinusPer100 ?? 0;
  const usg = stat.usgPct ?? 20;

  const perNorm = clamp((per - 15) / 15, 0, 1); // 30 PER ~ 1.0
  const wsNorm = clamp((ws - 4) / 12, 0, 1); // 16 WS ~ 1.0
  const ws48Norm = clamp((wsPer48 - 0.08) / 0.12, 0, 1); // .20 WS/48 ~ 1.0
  const bpmNorm = clamp((bpm - 0) / 8, 0, 1); // +8 BPM ~ 1.0
  const vorpNorm = clamp(vorp / 8, 0, 1); // 8 VORP ~ 1.0
  const onOffNorm = clamp((netOnOff + 4) / 12, 0, 1); // -4 to +8 -> 0..1

  // Usage: moderate usage with elite efficiency is ideal.
  const usageFactor = clamp(usg / 26, 0.6, 1.4);

  const raw =
    0.25 * perNorm +
    0.2 * wsNorm +
    0.15 * ws48Norm +
    0.2 * bpmNorm +
    0.1 * vorpNorm +
    0.1 * onOffNorm;

  // 0–30, then scaled by usage
  return clamp(raw * 30 * usageFactor, 0, 30);
}

/* -------------------------------------------------------------------------- */
/* 3. ERA ADJUSTMENT – 3pt / pace environment (+/- 5)                         */
/* -------------------------------------------------------------------------- */

export function applyEraAdjustment(
  score: number,
  stat: NbaStatLine,
  era: NbaEraContext
): number {
  if (!era.eraFrom || !era.eraTo) return score;

  const midEra = (era.eraFrom + era.eraTo) / 2;
  const threeRate = stat.threeRate ?? 0;
  let adjustment = 0;

  if (midEra < 1980) {
    // Pre-3pt era – don't over-reward 3pt volume
    adjustment -= threeRate * 5;
  } else if (midEra >= 2005) {
    // Spacing era – reward shooters
    adjustment += threeRate * 5;
  }

  return clamp(score + adjustment, 0, 100);
}

/* -------------------------------------------------------------------------- */
/* 4. TEAM FIT / CHEMISTRY – role balance, height, usage (+/- 10)            */
/* -------------------------------------------------------------------------- */

export function calculateCompatibilityValue(
  stat: NbaStatLine,
  fit: TeamFitContext
): number {
  let comp = 0;

  // a) Positional balance
  const posCount: Record<NbaPosition, number> = {
    PG: 0,
    SG: 0,
    SF: 0,
    PF: 0,
    C: 0,
  };
  fit.teamPositions.forEach((p) => {
    posCount[p] = (posCount[p] || 0) + 1;
  });

  const currentPosCount = posCount[fit.position] || 0;

  if (currentPosCount === 0) comp += 4; // filling a need
  else if (currentPosCount === 1) comp += 1; // fine
  else if (currentPosCount >= 2) comp -= 3 * (currentPosCount - 1); // overcrowded

  // b) Height fit
  const teamAvgHeight =
    fit.teamHeights.length > 0
      ? fit.teamHeights.reduce((a, b) => a + b, 0) / fit.teamHeights.length
      : fit.heightInches;

  const diff = fit.heightInches - teamAvgHeight;
  if (fit.position === "C" || fit.position === "PF") {
    comp += clamp(diff / 2, -3, 4);
  } else {
    comp += clamp(diff / 4, -2, 3);
  }

  // c) Usage fit
  const teamAvgUsage =
    fit.teamUsage.length > 0
      ? fit.teamUsage.reduce((a, b) => a + b, 0) / fit.teamUsage.length
      : 20;
  const playerUsage = stat.usgPct ?? 20;

  if (teamAvgUsage > 27) {
    // already star-heavy, low-usage helper is nice
    comp += clamp((teamAvgUsage - playerUsage) / 5, -4, 4);
  } else if (teamAvgUsage < 18) {
    // needs a star
    comp += clamp((playerUsage - teamAvgUsage) / 5, -4, 4);
  }

  return clamp(comp, -10, 10);
}

/* -------------------------------------------------------------------------- */
/* 5. ACCOLADES BONUS – All-NBA / All-Star / MVP shares (0–10)               */
/* -------------------------------------------------------------------------- */

function accoladeBonus(stat: NbaStatLine): number {
  let bonus = 0;

  if (stat.allStar) bonus += 1.5;

  if (stat.allNBA != null) {
    if (stat.allNBA === 1) bonus += 4;
    else if (stat.allNBA === 2) bonus += 3;
    else if (stat.allNBA === 3) bonus += 2;
  }

  if (stat.allDefense != null) {
    bonus += 1.5; // treat all-defense as strong signal
  }

  const mvp = stat.mvpShare ?? 0;
  const dpoy = stat.dpoyShare ?? 0;

  bonus += clamp(mvp * 5, 0, 5); // full MVP share ~ +5
  bonus += clamp(dpoy * 3, 0, 3); // full DPOY share ~ +3

  return clamp(bonus, 0, 10);
}

/* -------------------------------------------------------------------------- */
/* 6. FINAL SCORE – “2K-style” 0–100 overall                                  */
/* -------------------------------------------------------------------------- */

export function scoreNbaPlayer(
  stat: NbaStatLine,
  position: NbaPosition,
  era: NbaEraContext,
  fit: TeamFitContext
): number {
  const base = baseNbaScore(stat, position); // 0–60
  const adv = advancedNbaScore(stat); // 0–30
  const raw = base + adv; // 0–90-ish
  const eraAdjusted = applyEraAdjustment(raw, stat, era); // +/- 5
  const fitBonus = calculateCompatibilityValue(stat, fit); // -10..+10
  const accolade = accoladeBonus(stat); // 0–10

  const finalScore = eraAdjusted + fitBonus + accolade;

  return clamp(finalScore, 0, 100);
}
