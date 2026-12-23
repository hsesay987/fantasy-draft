// Player colors, kept apart from worlds.ts (about 150 KB of drawing code) so screens that
// only need a color do not load every world.
export const ACTOR_COLORS = ["#ff4d6d", "#4cc9f0", "#ffd23f", "#3ddc97", "#fb923c", "#c084fc"];
/** A player's color, fixed by their seat so it stays the same on every screen (game, results, flag). */
export const playerColor = (players: string[], name: string) => ACTOR_COLORS[Math.max(0, players.indexOf(name)) % ACTOR_COLORS.length]!;
