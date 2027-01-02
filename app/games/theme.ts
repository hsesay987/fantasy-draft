// A look for each game's own page: a sky from top to bottom, a ground colour, an accent and what floats in the sky.
// Every game picks its own, so a page feels like the game: the dark ones get stars, the bright ones clouds.
export type GameTheme = { top: string; bottom: string; accent: string; ink: string; sky: "clouds" | "stars" | "none" };

const t = (top: string, bottom: string, accent: string, sky: GameTheme["sky"] = "clouds", ink = "#07101f"): GameTheme => ({ top, bottom, accent, ink, sky });

export const THEMES: Record<string, GameTheme> = {
  "classic-draft": t("#5fb3e8", "#0f3d2a", "#ffd23f"),
  "auction-draft": t("#f4c15d", "#4a2a0c", "#ff6b3d"),
  loadout: t("#8aa0b8", "#1d2733", "#ff9f1c"),
  positions: t("#6ec6f0", "#0c4a24", "#b7f542"),
  "blind-rank": t("#3a2a6b", "#0d0a24", "#c9a7ff", "stars"),
  "spin-draft": t("#7b2cbf", "#12062b", "#ff4dd8", "stars"),
  "keep-or-delete": t("#5a1a1a", "#120808", "#ff4d4d", "stars"),
  "hot-air": t("#7fd3f7", "#f2a65a", "#ff5d73"),
  summit: t("#b9e3f7", "#2c4a6b", "#ffffff"),
  "top-rung": t("#ff9a62", "#3b1740", "#ffe27a"),
  pinpoint: t("#6fd6d0", "#0b3b46", "#ffe27a"),
  "vowel-play": t("#f7c25a", "#4b2a12", "#ff7a3d"),
  "pecking-order": t("#ffe08a", "#5a3a1a", "#ff6b3d"),
  "common-thread": t("#6f7bdc", "#14173f", "#ffd23f", "stars"),
  "six-degrees": t("#1f5f7a", "#06131f", "#ff9a3d", "stars"),
  "letter-swap": t("#c9703c", "#1a0f0a", "#ffc53d", "none"),
  costimation: t("#8fe3c0", "#0f4a3a", "#ffd23f"),
  "stat-draft": t("#4f8fe8", "#0b1e4a", "#ffd23f"),
  imposter: t("#3a1a2e", "#0d060b", "#ff4d6d", "stars"),
  "vote-games": t("#9d6bf0", "#1a0f45", "#ffd23f"),
  "in-sync": t("#4fc3c8", "#0c2a3d", "#ffd23f"),
  "party-trivia": t("#8a5cf0", "#150b3a", "#4cc9f0"),
  mafia: t("#1c2a52", "#06091a", "#ff4d6d", "stars", "#02050f"),
  "vowel-party": t("#ffc857", "#4d2a14", "#ff5d73"),
  "say-less": t("#ff8f7a", "#3d1230", "#ffe27a"),
  "name-place-animal-thing": t("#9be564", "#16401f", "#ffd23f"),
  dodge: t("#ffb347", "#5a1f0c", "#4cc9f0"),
  "toppic-cards": t("#ff7a9c", "#3b0f2e", "#ffd23f"),
  turncoat: t("#f08a4b", "#10243f", "#58c4ff"),
  "tall-order": t("#5b4a8a", "#141a33", "#ffc93c", "stars"),
  "punch-line": t("#ff5fa2", "#2a1236", "#ffd23f"),
  "stat-bluff": t("#3ddc97", "#0d2a22", "#ffd23f"),
  "mind-link": t("#a8e86b", "#0f3b2a", "#4cc9f0"),
};

export const DEFAULT_THEME: GameTheme = t("#7c6cf0", "#120d2b", "#ffd23f");
export const themeOf = (slug: string): GameTheme => THEMES[slug] ?? DEFAULT_THEME;
