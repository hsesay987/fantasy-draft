// Top Rung's lifeline buttons and the answer tick, shared by the solo climb and party rooms. No game code: room
// bundles import it without pulling in the solo game.
import type { Sprite as SpriteData } from "../components/pixel/sprites";
import type { Lifeline } from "../topicDraft/toprung/ladder";

export const LIFELINES: { id: Lifeline; label: string; help: string; icon: SpriteData }[] = [
  { id: "cut", label: "Cut Two", help: "Takes away two wrong options", icon: {
    rows: ["X.......X", ".X.....X.", "..X...X..", "...X.X...", "....X....", "...X.X...", ".RR...RR.", "R..R.R..R", ".RR...RR."],
    pal: { X: "#fff3dc", R: "#f4714f" } } },
  { id: "poll", label: "Crowd Poll", help: "Asks the crowd on the shore. They get shakier the higher you are", icon: {
    rows: [".......AA", ".......AA", "...BB..AA", "...BB..AA", "CC.BB..AA", "CC.BB..AA", "CC.BB..AA", "XXXXXXXXX"],
    pal: { A: "#ffd27a", B: "#8fc4ff", C: "#7fe0a8", X: "#fff3dc" } } },
  { id: "swap", label: "Swap", help: "Brings in a new question just as hard", icon: {
    rows: ["..A......", ".AA......", "AAAAAAAAA", ".AA......", "..A...B..", "......BB.", "BBBBBBBBB", "......BB.", "......B.."],
    pal: { A: "#ffd27a", B: "#8fc4ff" } } },
];
export const TICK: SpriteData = { rows: ["........G", ".......GG", "......GG.", "G....GG..", "GG..GG...", ".GGGG....", "..GG....."], pal: { G: "#0d3b22" } };
