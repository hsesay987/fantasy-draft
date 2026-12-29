// What a thumbs count looks like right after a click, shown before the server answers.
// The server's answer replaces it; a failed request puts the old counts back.
export type Thumbs = { up: number; down: number; mine: 1 | -1 | 0 };

/** `toggle`: the same thumb again clears it (rankings). Without it, a repeat changes nothing (community games). */
export function thumbsAfter(t: Thumbs, value: 1 | -1, toggle: boolean): Thumbs {
  const next: 1 | -1 | 0 = t.mine === value ? (toggle ? 0 : value) : value;
  let { up, down } = t;
  if (t.mine === 1) up--;
  if (t.mine === -1) down--;
  if (next === 1) up++;
  if (next === -1) down++;
  return { up: Math.max(0, up), down: Math.max(0, down), mine: next };
}
